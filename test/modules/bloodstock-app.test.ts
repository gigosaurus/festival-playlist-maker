// Tests of the Bloodstock app lineup source with the recorded Bloodstock app responses.
// When the API changes, record the responses again with
// test/fixtures/bloodstock-app/record.sh. A failing test then shows the change.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createBloodstockApp, isBloodstockFestival } from "../../src/bloodstock-app.ts";
import { openDatabase } from "../../src/database.ts";
import { addFestival, findFestivalForAdmin } from "../../src/festivals.ts";
import { bloodstockAppLineupUrl, withServiceRules, type HttpClient } from "../../src/http-client.ts";
import { combineLineupSources, type BloodstockAppSettings, type LineupRequest } from "../../src/lineup-source.ts";
import { currentLineup, getFestivalLineup } from "../../src/lineups.ts";
import { formatDateRange } from "../../src/pages/format.ts";
import {
  bloodstock2025Response,
  bloodstock2025With,
  bookingOf,
  recordedEntryCount,
  recordedNameCount,
  recordedYear,
  winterGatheringResponse,
} from "../support/bloodstock-app.ts";
import { FakeClock } from "../support/fake-clock.ts";
import { FakeHttpClient, type RecordedResponse } from "../support/fake-http-client.ts";
import { temporaryDatabasePath } from "../support/temporary-database.ts";
import { testSettings } from "../support/test-settings.ts";

const settings: BloodstockAppSettings = { source: "bloodstock-app" };
const request: LineupRequest = { name: "Bloodstock", year: recordedYear };
const changed = " The Bloodstock app API possibly changed. docs/lineup-sources/bloodstock-app.md tells you what to do.";

// The transport also records the headers of each request.
function setUp(response: RecordedResponse = bloodstock2025Response) {
  const transport = new FakeHttpClient();
  const headers: Headers[] = [];
  const recording: HttpClient = {
    send(request) {
      headers.push(new Headers(request.headers));
      return transport.send(request);
    },
  };
  const clock = new FakeClock();
  const bloodstockApp = createBloodstockApp(withServiceRules(recording, testSettings(), clock));
  transport.respondTo("GET", bloodstockAppLineupUrl, response);
  return { transport, headers, clock, bloodstockApp };
}

async function causeOf(response: RecordedResponse, lineupRequest: LineupRequest = request): Promise<string> {
  const { bloodstockApp } = setUp(response);
  const result = await bloodstockApp.getLineup(settings, lineupRequest);
  assert.equal(result.outcome, "failed");
  return result.outcome === "failed" ? result.cause : "";
}

test("getLineup gives each lineup entry of the recorded response, without the signing sessions", async () => {
  const { bloodstockApp } = setUp();

  const result = await bloodstockApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  assert.equal(result.version, undefined);
  assert.equal(result.lineup.timezone, "Europe/London");
  assert.equal(result.lineup.entries.length, recordedEntryCount);
  assert.equal(new Set(result.lineup.entries.map((entry) => entry.name)).size, recordedNameCount);
  assert.equal(result.lineup.entries.some((entry) => entry.stage === "Signing Tent"), false);
  assert.deepEqual(new Set(result.lineup.entries.map((entry) => entry.day)), new Set(["2025-08-07", "2025-08-08", "2025-08-09", "2025-08-10"]));
  assert.equal(new Set(result.lineup.entries.map((entry) => entry.stage)).size, 6);
});

test("getLineup gives the day, the stage and the local set times of each entry", async () => {
  const { bloodstockApp } = setUp();

  const result = await bloodstockApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  const entries = (name: string) => result.lineup.entries.filter((entry) => entry.name === name);
  // Gojira plays once: the signing session is not a lineup entry. The times have the offset +01:00.
  assert.deepEqual(entries("Gojira"), [{ name: "Gojira", stage: "Ronnie James Dio", day: "2025-08-10", start: "2025-08-10T21:10", end: "2025-08-10T22:40" }]);
  // "date" is 11 August for these sets. A set that starts before 06:00 is on the festival day before.
  assert.deepEqual(entries("SlipKnowt"), [
    { name: "SlipKnowt", stage: "Serpent's Lair (VIP)", day: "2025-08-10", start: "2025-08-10T23:00", end: "2025-08-11T00:30" },
  ]);
  assert.equal(entries("Bloodstock Closing Party")[0]!.day, "2025-08-10");
});

test("getLineup gives local times in winter time", async () => {
  const { bloodstockApp } = setUp(
    bloodstock2025With((body) => {
      const gojira = bookingOf(body, "Gojira");
      gojira.startTime = "2025-12-05T21:10:00.000+00:00";
      gojira.endTime = "2025-12-05T22:40:00.000Z";
    }),
  );

  const result = await bloodstockApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome !== "got") return;
  const gojira = result.lineup.entries.find((entry) => entry.name === "Gojira");
  assert.deepEqual(gojira, { name: "Gojira", stage: "Ronnie James Dio", day: "2025-12-05", start: "2025-12-05T21:10", end: "2025-12-05T22:40" });
});

test("getLineup gives the name only for an entry without a stage and set times", async () => {
  const { bloodstockApp } = setUp(
    bloodstock2025With((body) => {
      const booking = bookingOf(body, "Machine Head");
      booking.stage = null;
      booking.startTime = null;
      booking.endTime = null;
    }),
  );

  const result = await bloodstockApp.getLineup(settings, request);

  assert.equal(result.outcome, "got");
  if (result.outcome === "got") assert.deepEqual(result.lineup.entries.find((entry) => entry.name === "Machine Head"), { name: "Machine Head" });
});

test("getLineup sends only the request of the app, with no parameters and no headers", async () => {
  const { transport, headers, bloodstockApp } = setUp();

  await bloodstockApp.getLineup(settings, request);

  assert.deepEqual(transport.requests, [{ method: "GET", url: "https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup" }]);
  assert.deepEqual([...headers[0]!.keys()], []);
});

test("getLineup does not give the lineup of a different festival or a different year", async () => {
  // On 30 November 2026, the current festival of the app is Winter Gathering.
  assert.equal(
    await causeOf(winterGatheringResponse, { name: "Bloodstock", year: 2027 }),
    "The Bloodstock app has Winter Gathering 2026 (5 December 2026), not Bloodstock 2027. The app does not have the lineup of Bloodstock 2027 yet.",
  );
  assert.equal(
    await causeOf(bloodstock2025Response, { name: "Bloodstock Open Air", year: 2027 }),
    `The Bloodstock app has Bloodstock Open Air 2025 (${formatDateRange("2025-08-07", "2025-08-10")}), not Bloodstock Open Air 2027. The app does not have the lineup of Bloodstock Open Air 2027 yet.`,
  );
});

test("getLineup uses the first day as the year when the festival name has no year", async () => {
  const noYear = bloodstock2025With((body) => (body.clashfinder.name = "Bloodstock Open Air"));
  const { bloodstockApp } = setUp(noYear);

  assert.equal((await bloodstockApp.getLineup(settings, request)).outcome, "got");
  assert.match(await causeOf(noYear, { name: "Bloodstock", year: 2026 }), /not Bloodstock 2026/);
});

test("getLineup does not replace a lineup with an empty one", async () => {
  const onlySigningSessions = bloodstock2025With((body) => {
    body.bookings = body.bookings.filter((booking: Record<string, any>) => booking.stage.name === "Signing Tent");
  });
  assert.match(await causeOf(onlySigningSessions), /^The Bloodstock app has no artists for Bloodstock Open Air 2025\. The festival possibly did not announce artists yet\./);
  const noBookings = bloodstock2025With((body) => (body.bookings = []));
  assert.match(await causeOf(noBookings), /^The Bloodstock app has no artists for Bloodstock Open Air 2025\./);
});

test("getLineup gives a clear cause for a server error, a connection failure and a different response", async () => {
  const cases: [RecordedResponse, string][] = [
    [{ status: 503, body: "Service unavailable" }, "The Bloodstock app API did not give the lineup (status 503)."],
    [
      { status: 403, body: '{"message":"Missing Authentication Token"}' },
      `The Bloodstock app API gave status 403 for the lineup. A new app version can have a new address.${changed}`,
    ],
    [{ body: "<html>" }, `The Bloodstock app response is not valid JSON.${changed}`],
    [{ body: "[]" }, `The response is not a lineup object.${changed}`],
    [bloodstock2025With((body) => delete body.clashfinder), `The response has no "clashfinder" object.${changed}`],
    [bloodstock2025With((body) => (body.clashfinder.name = "")), `The response has no festival name in "clashfinder".${changed}`],
    [bloodstock2025With((body) => (body.bookings = {})), `The response has no "bookings" list.${changed}`],
    [bloodstock2025With((body) => (body.bookings[0] = "Gojira")), `A lineup entry in "bookings" is not an object.${changed}`],
    [
      bloodstock2025With((body) => {
        const booking = bookingOf(body, "Gojira");
        booking.id = "gojira-booking";
        booking.band.name = " ";
      }),
      `The lineup entry gojira-booking has no band name.${changed}`,
    ],
    [bloodstock2025With((body) => (bookingOf(body, "Gojira").stage = { id: "x" })), `The stage of Gojira has no name.${changed}`],
    [
      bloodstock2025With((body) => (bookingOf(body, "Gojira").startTime = "2025/08/10 21:10")),
      `The start time of Gojira is not a time in the known format: "2025/08/10 21:10".${changed}`,
    ],
    [
      bloodstock2025With((body) => {
        body.clashfinder.name = "Bloodstock Open Air";
        for (const booking of body.bookings) booking.startTime = null;
      }),
      `The festival name "Bloodstock Open Air" has no year, and the lineup entries have no days.${changed}`,
    ],
  ];
  for (const [response, cause] of cases) assert.equal(await causeOf(response), cause);

  const { transport, bloodstockApp } = setUp();
  transport.reset();
  const result = await bloodstockApp.getLineup(settings, request);
  assert.equal(result.outcome, "failed");
  if (result.outcome === "failed") assert.match(result.cause, /^The application could not connect to the Bloodstock app API: /);
});

test("the HTTP client refuses a request to a different address of the app", async () => {
  const transport = new FakeHttpClient();
  const client = withServiceRules(transport, testSettings(), new FakeClock());

  for (const url of [
    "https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getNews",
    "https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup?editionId=cm9ct3z2m02311dldazuftoj4",
  ]) {
    await assert.rejects(client.send(new Request(url)), /ADR-0009 does not permit/);
  }
  assert.equal(transport.requests.length, 0);
});

function addBloodstock(t: TestContext, year = recordedYear) {
  const database = openDatabase(temporaryDatabasePath(t));
  t.after(() => database.close());
  const added = addFestival(
    database,
    { name: "Bloodstock", year, startDate: `${year}-08-07`, endDate: `${year}-08-10`, expectedGenres: ["metal"], page: "bloodstock" },
    settings,
  );
  assert.equal(added.outcome, "added");
  return { database, id: added.outcome === "added" ? added.id : 0 };
}

function lineupSourceWith(bloodstockApp: ReturnType<typeof createBloodstockApp>) {
  return combineLineupSources({
    clashfinder: { getLineup: () => assert.fail("Clashfinder is not the source.") },
    downloadApp: { getLineup: () => assert.fail("The Download app is not the source.") },
    slamDunkApp: { getLineup: () => assert.fail("The Slam Dunk app is not the source.") },
    bloodstockApp,
  });
}

test("a lineup check stores the lineup of the Bloodstock app with no version", async (t) => {
  const { database, id } = addBloodstock(t);
  const { clock, bloodstockApp } = setUp();

  assert.equal((await getFestivalLineup(database, lineupSourceWith(bloodstockApp), clock, id)).outcome, "got");

  assert.equal(currentLineup(database, id).length, recordedNameCount);
  const { lineup_version } = database.prepare("SELECT lineup_version FROM festival WHERE id = ?").get(id) as { lineup_version: string | null };
  assert.equal(lineup_version, null);
});

test("a failure of the Bloodstock app records the cause and keeps the stored lineup", async (t) => {
  const { database, id } = addBloodstock(t);
  const { transport, clock, bloodstockApp } = setUp();
  const source = lineupSourceWith(bloodstockApp);

  assert.equal((await getFestivalLineup(database, source, clock, id)).outcome, "got");
  transport.respondTo("GET", bloodstockAppLineupUrl, { status: 500, body: "" });
  const failed = await getFestivalLineup(database, source, clock, id);

  assert.deepEqual(failed, { outcome: "failed", cause: "The Bloodstock app API did not give the lineup (status 500)." });
  assert.equal(currentLineup(database, id).length, recordedNameCount);
  assert.equal(findFestivalForAdmin(database, id)!.lineupProblem?.cause, "The Bloodstock app API did not give the lineup (status 500).");
});

test("a Bloodstock festival records the cause when the app has a different festival, and gets no lineup", async (t) => {
  const { database, id } = addBloodstock(t, 2027);
  const { clock, bloodstockApp } = setUp(winterGatheringResponse);

  const result = await getFestivalLineup(database, lineupSourceWith(bloodstockApp), clock, id);

  assert.equal(result.outcome, "failed");
  assert.equal(currentLineup(database, id).length, 0);
  assert.equal(
    findFestivalForAdmin(database, id)!.lineupProblem?.cause,
    "The Bloodstock app has Winter Gathering 2026 (5 December 2026), not Bloodstock 2027. The app does not have the lineup of Bloodstock 2027 yet.",
  );
});

test("isBloodstockFestival accepts only the name of Bloodstock", () => {
  assert.ok(isBloodstockFestival("Bloodstock"));
  assert.ok(isBloodstockFestival(" bloodstock  open air "));
  assert.equal(isBloodstockFestival("Winter Gathering"), false);
  assert.equal(isBloodstockFestival("Bloodstock Winter Gathering"), false);
  assert.equal(isBloodstockFestival("Download"), false);
});
