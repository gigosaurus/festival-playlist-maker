// Tests of the Slam Dunk app lineup source with the recorded Slam Dunk app response.
// When the API changes, record the response again with
// test/fixtures/slam-dunk-app/record.sh. A failing test then shows the change.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openDatabase } from "../../src/database.ts";
import { addFestival, changeLineupSource, findFestivalForAdmin } from "../../src/festivals.ts";
import { withServiceRules, type HttpClient } from "../../src/http-client.ts";
import { combineLineupSources, type LineupRequest, type SlamDunkAppSettings } from "../../src/lineup-source.ts";
import { currentLineup, getFestivalLineup, lastLineupChange } from "../../src/lineups.ts";
import { formatDateRange } from "../../src/pages/format.ts";
import { createSlamDunkApp, isSlamDunkFestival, slamDunkAppEventUrl } from "../../src/slam-dunk-app.ts";
import { FakeClock } from "../support/fake-clock.ts";
import { FakeHttpClient, type RecordedResponse } from "../support/fake-http-client.ts";
import {
  artistTabs,
  event2027Response,
  event2027With,
  eventResponse,
  eventWith,
  recorded2027ArtistCount,
  recorded2027Etag,
  recordedArtistCount,
  recordedEntryCount,
  recordedEtag,
  recordedYear,
  stageAreas,
} from "../support/slam-dunk-app.ts";
import { temporaryDatabasePath } from "../support/temporary-database.ts";
import { testSettings } from "../support/test-settings.ts";

const settings: SlamDunkAppSettings = { source: "slam-dunk-app" };
const request: LineupRequest = { name: "Slam Dunk", year: recordedYear };

// The transport also records the headers of each request.
function setUp(response: RecordedResponse = eventResponse) {
  const transport = new FakeHttpClient();
  const headers: Headers[] = [];
  const recording: HttpClient = {
    send(request) {
      headers.push(new Headers(request.headers));
      return transport.send(request);
    },
  };
  const clock = new FakeClock();
  const slamDunkApp = createSlamDunkApp(withServiceRules(recording, testSettings(), clock));
  transport.respondTo("GET", slamDunkAppEventUrl, response);
  return { transport, headers, clock, slamDunkApp };
}

async function causeOf(response: RecordedResponse, lineupRequest: LineupRequest = request): Promise<string> {
  const { slamDunkApp } = setUp(response);
  const result = await slamDunkApp.getLineup(settings, lineupRequest);
  assert.equal(result.outcome, "failed");
  return result.outcome === "failed" ? result.cause : "";
}

test("getLineup gives each artist on the stages of the recorded response, with the ETag as the version", async () => {
  const { slamDunkApp } = setUp();

  const result = await slamDunkApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  assert.equal(result.version, recordedEtag);
  assert.equal(result.lineup.timezone, "Europe/London");
  assert.equal(result.lineup.entries.length, recordedEntryCount);
  const names = new Set(result.lineup.entries.map((entry) => entry.name));
  assert.equal(names.size, recordedArtistCount);
  assert.ok(names.has("GOOD CHARLOTTE"));
  // "CLOSING PARTY" has no artist.
  assert.equal(names.has("CLOSING PARTY"), false);
  // The FAQ pages and the food vendors are areas, but they are not stages.
  assert.equal(names.has("When does Slam Dunk Festival take place?"), false);
  assert.deepEqual(new Set(result.lineup.entries.map((entry) => entry.day)), new Set(["2026-05-23", "2026-05-24"]));
  assert.equal(new Set(result.lineup.entries.map((entry) => entry.stage)).size, 6);
});

test("getLineup gives the day, the stage and the local set times of each entry", async () => {
  const { slamDunkApp } = setUp();

  const result = await slamDunkApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  // startTime "2026-05-23T11:35:00.000Z" is 12:35 in British Summer Time, and length is 35 minutes.
  const unpeople = result.lineup.entries.filter((entry) => entry.name === "UNPEOPLE");
  assert.equal(unpeople.length, 2);
  assert.deepEqual(unpeople[0], { name: "UNPEOPLE", stage: "Main Stage West", day: "2026-05-23", start: "2026-05-23T12:35", end: "2026-05-23T13:10" });
  assert.equal(unpeople[1]!.day, "2026-05-24");
  const goodCharlotte = result.lineup.entries.find((entry) => entry.name === "GOOD CHARLOTTE" && entry.day === "2026-05-24");
  assert.deepEqual(goodCharlotte, { name: "GOOD CHARLOTTE", stage: "Main Stage West", day: "2026-05-24", start: "2026-05-24T21:00", end: "2026-05-24T22:20" });
});

test("getLineup gives no end time for a set with length 0, and no entry for a performance with artists null", async () => {
  const { slamDunkApp } = setUp(
    eventWith((event) => {
      const lineup = stageAreas(event)[0]!.lineup;
      lineup[0].length = 0;
      lineup[1].performance.artists = null;
    }),
  );

  const result = await slamDunkApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  const unpeople = result.lineup.entries.find((entry) => entry.name === "UNPEOPLE" && entry.day === "2026-05-23");
  assert.deepEqual(unpeople, { name: "UNPEOPLE", stage: "Main Stage West", day: "2026-05-23", start: "2026-05-23T12:35" });
  assert.equal(result.lineup.entries.length, recordedEntryCount - 1);
});

test("getLineup sends only the request of the app, with the app headers", async () => {
  const { transport, headers, slamDunkApp } = setUp();

  await slamDunkApp.getLineup(settings, request);

  assert.deepEqual(transport.requests, [{ method: "GET", url: "https://services2.festyvent.com/festyvent/ws/event/fHcz46JT3qDEtFfEQnxecJ" }]);
  assert.equal(headers[0]!.get("cache-control"), "max-age=0");
  assert.equal(headers[0]!.get("if-none-match"), null);
});

test("getLineup sends the version in If-None-Match, and status 304 gives an unchanged lineup", async () => {
  const { headers, slamDunkApp } = setUp({ status: 304 });

  const result = await slamDunkApp.getLineup(settings, { name: "Slam Dunk", year: recordedYear, version: recordedEtag });

  assert.deepEqual(result, { outcome: "unchanged" });
  assert.equal(headers[0]!.get("if-none-match"), recordedEtag);
});

test("getLineup does not give the lineup of a different year", async () => {
  assert.equal(
    await causeOf(eventResponse, { name: "Slam Dunk", year: 2027 }),
    `The Slam Dunk app has the festival of ${formatDateRange("2026-05-23", "2026-05-24")}, not the 2027 festival. The app does not have the 2027 lineup yet.`,
  );
});

test("getLineup does not give the set times of a stage that hides them", async () => {
  const { slamDunkApp } = setUp(
    eventWith((event) => {
      const stage = stageAreas(event).find((area) => area.name === "Main Stage West")!;
      stage.description = JSON.stringify({ ...JSON.parse(stage.description), hideTimesForPerformances: "yes" });
    }),
  );

  const result = await slamDunkApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  const entry = result.lineup.entries.find((each) => each.name === "UNPEOPLE");
  assert.deepEqual(entry, { name: "UNPEOPLE", stage: "Main Stage West", day: "2026-05-23" });
});

test("getLineup gives a clear cause when the event identifier does not exist", async () => {
  for (const status of [403, 404]) {
    const cause = await causeOf({ status, body: "<Error><Code>AccessDenied</Code></Error>" });
    assert.equal(
      cause,
      `The Slam Dunk app API gave status ${status} for the event. A new app version can have a new event identifier. The application uses "fHcz46JT3qDEtFfEQnxecJ". The Slam Dunk app API possibly changed. docs/lineup-sources/slam-dunk-app.md tells you what to do.`,
    );
  }
});

test("getLineup gives a clear cause for a server error, a connection failure and a different response", async () => {
  const changed = " The Slam Dunk app API possibly changed. docs/lineup-sources/slam-dunk-app.md tells you what to do.";
  const cases: [RecordedResponse, string][] = [
    [{ status: 503, body: "Service unavailable" }, "The Slam Dunk app API did not give the lineup (status 503)."],
    [{ body: "<html>" }, `The Slam Dunk app response is not valid JSON.${changed}`],
    [{ body: "[]" }, `The response is not an event object.${changed}`],
    [eventWith((event) => delete event.tz), `The event has no "tz" time zone.${changed}`],
    [eventWith((event) => (event.officialStart = 1779523200)), `The official start of the event is not a time in the known format: 1779523200.${changed}`],
    [eventWith((event) => (event.areas = {})), `The event has no "areas" list.${changed}`],
    [eventWith((event) => (stageAreas(event)[0]!.lineup = null)), `The stage Main Stage West has no "lineup" list.${changed}`],
    [
      eventWith((event) => (stageAreas(event)[0]!.lineup[0].startTime = "2026/05/23 12:35")),
      `The start time of UNPEOPLE is not a time in the known format: "2026/05/23 12:35".${changed}`,
    ],
    [
      eventWith((event) => (stageAreas(event)[0]!.lineup[0].length = "35")),
      `The length of the set of UNPEOPLE is not a number of minutes: "35".${changed}`,
    ],
    [
      eventWith((event) => (stageAreas(event)[0]!.lineup[0].performance.artists[0].artist.name = "")),
      `An artist of the performance UNPEOPLE has no name.${changed}`,
    ],
    [{ status: 304 }, `The Slam Dunk app API gave status 304 to a request without If-None-Match.${changed}`],
  ];
  for (const [response, cause] of cases) assert.equal(await causeOf(response), cause);

  const { transport, slamDunkApp } = setUp();
  transport.reset();
  const result = await slamDunkApp.getLineup(settings, request);
  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") assert.match(result.cause, /^The application could not connect to the Slam Dunk app API: /);
});

test("getLineup gives the artists on the artist tab when the stages have no lineup entries", async () => {
  const { slamDunkApp } = setUp(event2027Response);

  const result = await slamDunkApp.getLineup(settings, { name: "Slam Dunk", year: 2027 });

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  assert.equal(result.version, recorded2027Etag);
  assert.equal(result.lineup.timezone, "Europe/London");
  assert.equal(result.lineup.entries.length, recorded2027ArtistCount);
  // Before the timetable, an entry has no day, stage or set times.
  assert.deepEqual(
    result.lineup.entries.find((entry) => entry.name === "BILLY TALENT"),
    { name: "BILLY TALENT" },
  );
});

test("getLineup does not add the artists on the artist tab when the stages have lineup entries", async () => {
  // In the 2026 response, 3 artists with the tag "sd26" are not on a stage.
  const { slamDunkApp } = setUp();

  const result = await slamDunkApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome === "got") assert.equal(new Set(result.lineup.entries.map((entry) => entry.name)).size, recordedArtistCount);
});

test("getLineup uses the tag of each artist tab, as the app does", async () => {
  // The app finds a tag in artistTag without case: the tag "ARTIST" finds "artist" and "headline-artist".
  const response = event2027With((event) => {
    for (const tab of artistTabs(event)) tab.tag = "ARTIST";
    event.performances[0].artists[0].artist.artistTag = "headline-artist";
    event.performances[1].artists[0].artist.artistTag = "sd26";
  });
  const { slamDunkApp } = setUp(response);

  const result = await slamDunkApp.getLineup(settings, { name: "Slam Dunk", year: 2027 });

  assert.equal(result.outcome, "got");
  if (result.outcome === "got") assert.equal(result.lineup.entries.length, recorded2027ArtistCount - 1);
});

test("getLineup does not replace a lineup with an empty one", async () => {
  const cause = /^The Slam Dunk app has no artists on its stages or its artist tabs\. The festival possibly did not announce artists yet\./;
  const noStages = eventWith((event) => {
    for (const area of stageAreas(event)) area.description = "";
    event.theme.tabConfig = [];
  });
  assert.match(await causeOf(noStages), cause);
  const noTaggedArtists = event2027With((event) => {
    for (const tab of artistTabs(event)) tab.tag = "sd28";
  });
  assert.match(await causeOf(noTaggedArtists, { name: "Slam Dunk", year: 2027 }), cause);
});

test("getLineup gives a clear cause for a different list of performances", async () => {
  const changed = " The Slam Dunk app API possibly changed. docs/lineup-sources/slam-dunk-app.md tells you what to do.";
  const cases: [RecordedResponse, string][] = [
    [event2027With((event) => delete event.performances), `The event has no "performances" list.${changed}`],
    [event2027With((event) => (event.performances[0] = "BOWLING FOR SOUP")), `A performance of the event is not an object.${changed}`],
    [
      event2027With((event) => (event.performances[0].artists = {})),
      `The "artists" of the performance BOWLING FOR SOUP is not a list.${changed}`,
    ],
    [
      event2027With((event) => (event.performances[0].artists[0].artist.name = " ")),
      `An artist of the performance BOWLING FOR SOUP has no name.${changed}`,
    ],
  ];
  for (const [response, cause] of cases) assert.equal(await causeOf(response, { name: "Slam Dunk", year: 2027 }), cause);
});

test("the HTTP client refuses a request to a different address of the app", async () => {
  const transport = new FakeHttpClient();
  const client = withServiceRules(transport, testSettings(), new FakeClock());

  await assert.rejects(client.send(new Request("https://services2.festyvent.com/festyvent/ws/members/me")), /ADR-0008 does not permit/);
  assert.equal(transport.requests.length, 0);
});

function addSlamDunk(t: TestContext, year = recordedYear) {
  const database = openDatabase(temporaryDatabasePath(t));
  t.after(() => database.close());
  const added = addFestival(
    database,
    { name: "Slam Dunk", year, startDate: `${year}-05-23`, endDate: `${year}-05-24`, expectedGenres: ["pop punk"], page: "sdf26" },
    settings,
  );
  assert.equal(added.outcome, "added");
  return { database, id: added.outcome === "added" ? added.id : 0 };
}

function lineupSourceWith(slamDunkApp: ReturnType<typeof createSlamDunkApp>) {
  return combineLineupSources({
    clashfinder: { getLineup: () => assert.fail("Clashfinder is not the source.") },
    downloadApp: { getLineup: () => assert.fail("The Download app is not the source.") },
    slamDunkApp,
    bloodstockApp: { getLineup: () => assert.fail("The Bloodstock app is not the source.") },
  });
}

test("a lineup check sends the ETag of the stored lineup, and status 304 keeps the lineup", async (t) => {
  const { database, id } = addSlamDunk(t);
  const { transport, headers, clock, slamDunkApp } = setUp();
  const source = lineupSourceWith(slamDunkApp);

  assert.equal((await getFestivalLineup(database, source, clock, id)).outcome, "got");
  const updatedAt = findFestivalForAdmin(database, id)!.lineupUpdatedAt;
  transport.respondTo("GET", slamDunkAppEventUrl, { status: 304 });
  clock.advance(24 * 60 * 60_000);
  const second = await getFestivalLineup(database, source, clock, id);

  assert.deepEqual(second, { outcome: "unchanged" });
  assert.equal(headers[1]!.get("if-none-match"), recordedEtag);
  assert.equal(currentLineup(database, id).length, recordedArtistCount);
  // The lineup is the same as a lineup that the check got again: its time is the
  // time of this check, and the check records no change.
  const festival = findFestivalForAdmin(database, id)!;
  assert.notDeepEqual(festival.lineupUpdatedAt, updatedAt);
  assert.deepEqual(festival.lineupUpdatedAt, clock.now());
  assert.equal(festival.lineupProblem, undefined);
  assert.equal(lastLineupChange(database, id), undefined);
  const { lineup_checked_at } = database.prepare("SELECT lineup_checked_at FROM festival WHERE id = ?").get(id) as { lineup_checked_at: string };
  assert.equal(lineup_checked_at, clock.now().toISOString());
});

test("a change of the lineup source removes the stored ETag", async (t) => {
  const { database, id } = addSlamDunk(t);
  const { headers, clock, slamDunkApp } = setUp();
  const source = lineupSourceWith(slamDunkApp);

  await getFestivalLineup(database, source, clock, id);
  changeLineupSource(database, id, { source: "clashfinder", page: "sdf26", pageName: "Slam Dunk 2026" });
  changeLineupSource(database, id, settings);
  await getFestivalLineup(database, source, clock, id);

  assert.equal(headers[1]!.get("if-none-match"), null);
});

test("a failure of the Slam Dunk app records the cause and keeps the stored lineup", async (t) => {
  const { database, id } = addSlamDunk(t);
  const { transport, clock, slamDunkApp } = setUp();
  const source = lineupSourceWith(slamDunkApp);

  assert.equal((await getFestivalLineup(database, source, clock, id)).outcome, "got");
  transport.respondTo("GET", slamDunkAppEventUrl, { status: 500, body: "" });
  const failed = await getFestivalLineup(database, source, clock, id);

  assert.deepEqual(failed, { outcome: "failed", cause: "The Slam Dunk app API did not give the lineup (status 500)." });
  assert.equal(currentLineup(database, id).length, recordedArtistCount);
  assert.equal(findFestivalForAdmin(database, id)!.lineupProblem?.cause, "The Slam Dunk app API did not give the lineup (status 500).");
});

test("a festival of a different year records the cause and gets no lineup", async (t) => {
  const { database, id } = addSlamDunk(t, 2027);
  const { clock, slamDunkApp } = setUp();

  const result = await getFestivalLineup(database, lineupSourceWith(slamDunkApp), clock, id);

  assert.equal(result.outcome, "failed");
  assert.equal(currentLineup(database, id).length, 0);
  assert.ok(findFestivalForAdmin(database, id)!.lineupProblem!.cause.startsWith("The Slam Dunk app has the festival of 23"));
});

test("isSlamDunkFestival accepts only the name of Slam Dunk", () => {
  assert.ok(isSlamDunkFestival("Slam Dunk"));
  assert.ok(isSlamDunkFestival(" slam  dunk festival "));
  assert.equal(isSlamDunkFestival("Download"), false);
  assert.equal(isSlamDunkFestival("Slam Dunk Japan"), false);
});
