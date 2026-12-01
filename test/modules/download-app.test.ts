// Tests of the Download app lineup source with recorded Download app responses.
// When the API changes, record the responses again with
// test/fixtures/download-app/record.sh. A failing test then shows the change.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openDatabase } from "../../src/database.ts";
import {
  createDownloadApp,
  downloadAppArtistsUrl,
  downloadAppEditionUrl,
  downloadAppStagesUrl,
  isDownloadFestival,
} from "../../src/download-app.ts";
import { addFestival, findFestivalForAdmin } from "../../src/festivals.ts";
import { downloadAppRequestDelay, withServiceRules, type HttpClient } from "../../src/http-client.ts";
import { combineLineupSources, type DownloadAppSettings } from "../../src/lineup-source.ts";
import { currentLineup, getFestivalLineup } from "../../src/lineups.ts";
import {
  artistsPage1WithPerformances,
  artistsPage2Url,
  dayIds,
  publishedArtistCount,
  recordedLineup,
  stageIds,
} from "../support/download-app.ts";
import { FakeClock } from "../support/fake-clock.ts";
import { FakeHttpClient, type RecordedResponse } from "../support/fake-http-client.ts";
import { temporaryDatabasePath } from "../support/temporary-database.ts";
import { testSettings } from "../support/test-settings.ts";

const settings: DownloadAppSettings = { source: "download-app" };

// The transport also records the headers of each request.
// key: null for an .env file without DOWNLOAD_APP_KEY.
function setUp(key: string | null = "test-download-app-key") {
  const transport = new FakeHttpClient();
  const headers: Headers[] = [];
  const recording: HttpClient = {
    send(request) {
      headers.push(new Headers(request.headers));
      return transport.send(request);
    },
  };
  const clock = new FakeClock();
  const { downloadAppKey: _, ...base } = testSettings();
  const appSettings = key === null ? base : { ...base, downloadAppKey: key };
  const downloadApp = createDownloadApp(withServiceRules(recording, appSettings, clock), appSettings);
  for (const [url, response] of recordedLineup) transport.respondTo("GET", url, response);
  return { transport, headers, clock, downloadApp };
}

function respond(transport: FakeHttpClient, url: string, response: RecordedResponse): void {
  transport.respondTo("GET", url, response);
}

test("getLineup gives each published artist of the recorded responses, without the deleted artists", async () => {
  const { downloadApp } = setUp();

  const result = await downloadApp.getLineup(settings);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  assert.equal(result.lineup.timezone, "Europe/London");
  assert.equal(result.lineup.entries.length, publishedArtistCount);
  const names = result.lineup.entries.map((entry) => entry.name);
  assert.ok(names.includes("High Vis"));
  assert.ok(names.includes("The Hives"));
  assert.equal(new Set(names).size, publishedArtistCount);
  // On 19 November 2026, no artist had a performance, so there are no days, stages or set times.
  assert.ok(result.lineup.entries.every((entry) => Object.keys(entry).length === 1));
});

test("getLineup sends the requests of the app, one at a time, with the app headers and a pause", async () => {
  const { transport, headers, clock, downloadApp } = setUp();

  await downloadApp.getLineup(settings);

  assert.deepEqual(
    transport.requests.map((request) => `${request.method} ${request.url}`),
    [downloadAppEditionUrl, downloadAppStagesUrl, downloadAppArtistsUrl, artistsPage2Url].map((url) => `GET ${url}`),
  );
  for (const each of headers) {
    assert.equal(each.get("x-protect"), "test-download-app-key");
    assert.equal(each.get("x-platform"), "android");
    assert.equal(each.get("x-app-version"), "13.4.2");
    assert.equal(each.get("x-event-identifier"), "downloadfestival");
    assert.equal(each.get("x-edition-identifier"), "downloadfestival2026");
    assert.equal(each.get("user-agent"), "okhttp/4.12.0");
    assert.equal(each.get("accept"), "application/json");
    assert.equal([...each.keys()].some((name) => name.startsWith("x-account")), false);
  }
  assert.deepEqual(clock.sleeps, [downloadAppRequestDelay, downloadAppRequestDelay, downloadAppRequestDelay]);
});

test("getLineup gives the day, the stage and the local set times of each performance", async () => {
  const { transport, downloadApp } = setUp();
  respond(
    transport,
    downloadAppArtistsUrl,
    artistsPage1WithPerformances([
      { stage_id: stageIds.avalanche, date_id: dayIds.friday, start_time: "2026-06-12T15:30:00+00:00", end_time: "2026-06-12T16:15:00+00:00" },
      // After midnight, the performance is on the day before (the day ends at 05:00 UTC).
      { stage_id: stageIds.opus, date_id: dayIds.friday, start_time: "2026-06-12T23:30:00+00:00", end_time: "2026-06-13T00:20:00+00:00" },
      // A hidden end time, and an unknown stage.
      { stage_id: 1, date_id: dayIds.saturday, start_time: "2026-06-13T12:00:00+00:00", end_time: "2026-06-13T12:40:00+00:00", hide_end_time: true },
      // A placeholder and a deleted performance give no set.
      { stage_id: stageIds.apex, date_id: dayIds.wednesday, is_placeholder: true },
      { stage_id: stageIds.apex, date_id: dayIds.thursday, deleted_at: "2026-11-20T10:00:00+00:00" },
    ]),
  );

  const result = await downloadApp.getLineup(settings);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  assert.equal(result.lineup.entries.length, publishedArtistCount + 2);
  assert.deepEqual(
    result.lineup.entries.filter((entry) => entry.name === "High Vis"),
    [
      { name: "High Vis", day: "2026-06-12", stage: "The Avalanche Stage hosted by Kerrang! Radio", start: "2026-06-12T16:30", end: "2026-06-12T17:15" },
      { name: "High Vis", day: "2026-06-12", stage: "Opus Stage", start: "2026-06-13T00:30", end: "2026-06-13T01:20" },
      { name: "High Vis", day: "2026-06-13", start: "2026-06-13T13:00" },
    ],
  );
});

test("getLineup gives a clear cause when a set time has a different format", async () => {
  const { transport, downloadApp } = setUp();
  respond(transport, downloadAppArtistsUrl, artistsPage1WithPerformances([{ stage_id: stageIds.apex, date_id: dayIds.friday, start_time: 1781278200 }]));

  const result = await downloadApp.getLineup(settings);

  assert.deepEqual(result, {
    outcome: "failed",
    cause:
      "The start time of High Vis is not a time in the known format: 1781278200. The Download app API possibly changed. docs/lineup-sources/download-app.md tells you what to do.",
  });
});

test("getLineup gives a clear cause when the API refuses the x-protect value", async () => {
  const { transport, downloadApp } = setUp();
  respond(transport, downloadAppEditionUrl, { status: 401, body: '{"message":"Unauthorized"}' });

  const result = await downloadApp.getLineup(settings);

  assert.deepEqual(result, {
    outcome: "failed",
    cause:
      "The Download app API refused the x-protect value (status 401). A new app version can have a new value. Check DOWNLOAD_APP_KEY in the .env file. docs/lineup-sources/download-app.md tells you how to get the value.",
  });
  assert.equal(transport.requests.length, 1);
});

test("getLineup gives a clear cause when the edition does not exist", async () => {
  const { transport, downloadApp } = setUp();
  respond(transport, downloadAppEditionUrl, { status: 404, body: "{}" });

  const result = await downloadApp.getLineup(settings);

  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.match(result.cause, /^The Download app API gave status 404 for the edition\. A new app version can have new identifiers\. The application uses the edition "downloadfestival2026"\./);
});

test("getLineup gives a clear cause for a server error, a connection failure and a different response", async () => {
  const cases: [string, RecordedResponse | undefined, string][] = [
    [downloadAppStagesUrl, { status: 503, body: "Service unavailable" }, "The Download app API did not give the stages (status 503)."],
    [downloadAppArtistsUrl, { body: "<html>" }, "The Download app response for the artists is not valid JSON."],
    [downloadAppArtistsUrl, { body: '{"artists": []}' }, 'The artist list has no "data" list.'],
    [downloadAppEditionUrl, { body: '{"id": 984}' }, 'The edition has no "dates" list.'],
    [
      downloadAppArtistsUrl,
      { body: JSON.stringify({ data: [], _links: { next: "https://app.appmiral.com/function/user" } }) },
      "The next page of the artist list is not an address of the artist list.",
    ],
    [downloadAppArtistsUrl, { body: '{"data": [{"id": 1, "published": true}]}' }, "The published artist 1 has no name."],
  ];
  for (const [url, response, cause] of cases) {
    const { transport, downloadApp } = setUp();
    if (response !== undefined) respond(transport, url, response);
    const result = await downloadApp.getLineup(settings);
    assert.equal(result.outcome, "failed", url);
    if (result.outcome === "failed") assert.ok(result.cause.startsWith(cause), result.cause);
  }

  const { transport, downloadApp } = setUp();
  transport.reset();
  const result = await downloadApp.getLineup(settings);
  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") assert.match(result.cause, /^The application could not connect to the Download app API: /);
});

test("getLineup does not replace a lineup with an empty one", async () => {
  const { transport, downloadApp } = setUp();
  respond(transport, downloadAppArtistsUrl, { body: JSON.stringify({ data: [{ id: 1, deleted_at: "2026-11-19T08:31:04+00:00" }], _links: {} }) });

  assert.deepEqual(await downloadApp.getLineup(settings), { outcome: "failed", cause: "The Download app has no published artists." });
});

test("without DOWNLOAD_APP_KEY, the Download app is not available and sends no request", async () => {
  const { transport, downloadApp } = setUp(null);

  const result = await downloadApp.getLineup(settings);

  assert.equal(downloadApp.available, false);
  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") assert.match(result.cause, /Check DOWNLOAD_APP_KEY in the \.env file\./);
  assert.equal(transport.requests.length, 0);
});

test("the HTTP client refuses a request to a different address of the app", async () => {
  const clock = new FakeClock();
  const transport = new FakeHttpClient();
  const client = withServiceRules(transport, { ...testSettings(), downloadAppKey: "key" }, clock);

  await assert.rejects(client.send(new Request("https://app.appmiral.com/function/tickets")), /ADR-0007 does not permit/);
  assert.equal(transport.requests.length, 0);
});

test("a failure of the Download app records the cause and keeps the stored lineup", async (t: TestContext) => {
  const database = openDatabase(temporaryDatabasePath(t));
  t.after(() => database.close());
  const { transport, clock, downloadApp } = setUp();
  const added = addFestival(
    database,
    { name: "Download", year: 2027, startDate: "2027-06-09", endDate: "2027-06-13", expectedGenres: ["metal"], page: "download27" },
    settings,
  );
  assert.equal(added.outcome, "added");
  const id = added.outcome === "added" ? added.id : 0;
  const source = combineLineupSources({
    clashfinder: { getLineup: () => assert.fail("Clashfinder is not the source.") },
    downloadApp,
    slamDunkApp: { getLineup: () => assert.fail("The Slam Dunk app is not the source.") },
    bloodstockApp: { getLineup: () => assert.fail("The Bloodstock app is not the source.") },
  });

  assert.equal((await getFestivalLineup(database, source, clock, id)).outcome, "got");
  respond(transport, downloadAppStagesUrl, { status: 500, body: "" });
  const failed = await getFestivalLineup(database, source, clock, id);

  assert.deepEqual(failed, { outcome: "failed", cause: "The Download app API did not give the stages (status 500)." });
  assert.equal(currentLineup(database, id).length, publishedArtistCount);
  assert.equal(findFestivalForAdmin(database, id)!.lineupProblem?.cause, "The Download app API did not give the stages (status 500).");
});

test("isDownloadFestival accepts only the name of Download", () => {
  assert.ok(isDownloadFestival("Download"));
  assert.ok(isDownloadFestival(" download  festival "));
  assert.equal(isDownloadFestival("Bloodstock"), false);
  assert.equal(isDownloadFestival("Download Pilot"), false);
});
