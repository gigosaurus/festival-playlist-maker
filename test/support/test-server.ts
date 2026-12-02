// Starts the application for the Playwright tests, with a fake HTTP client, a
// fake clock and a new database file in a temporary directory.
// Tests control the fakes through the /__test/ routes. Only this server has them.
// A reset starts a new application with a new database, so that no data, cache
// or request pacing goes from one test to the next.
// Each Playwright worker starts its own test server, so that the workers can run
// tests at the same time. Without PORT, the server listens on a free port. It
// writes the port in the line "Test server listens on port <port>.".
import "./no-network.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { createApp } from "../../src/app.ts";
import { saveArtistMatch } from "../../src/artist-matches.ts";
import { openDatabase } from "../../src/database.ts";
import { addFestival, publishFestival } from "../../src/festivals.ts";
import { getFestivalLineup } from "../../src/lineups.ts";
import { savePredictedSongs } from "../../src/predicted-songs.ts";
import { saveFoundSpotifyArtist } from "../../src/spotify-artists.ts";
import { FakeClock } from "./fake-clock.ts";
import { FakeHttpClient, type RecordedResponse } from "./fake-http-client.ts";
import { testSettings } from "./test-settings.ts";

const directory = mkdtempSync(join(tmpdir(), "festival-playlist-maker-"));
const httpClient = new FakeHttpClient();
let clock = new FakeClock();
let databaseNumber = 0;
// The task of the lineup check schedule. It runs only when a test asks (/__test/lineup-check).
let scheduledTask: (() => Promise<void>) | undefined;
let database = openDatabase(join(directory, `test-${databaseNumber}.sqlite`));
// The origin and the application are set when the server listens, because the port is known only then.
let origin = "";
let app: ReturnType<typeof newApp>;

function newApp() {
  return createApp({
    database,
    httpClient,
    clock,
    settings: testSettings(origin),
    schedule: (task) => {
      scheduledTask = task;
    },
  });
}

const control = new Hono()
  .post("/__test/reset", (context) => {
    httpClient.reset();
    clock = new FakeClock();
    database.close();
    databaseNumber++;
    database = openDatabase(join(directory, `test-${databaseNumber}.sqlite`));
    app = newApp();
    return context.body(null, 204);
  })
  // Stops the application and starts it again with the same database file and clock.
  .post("/__test/restart", (context) => {
    database.close();
    database = openDatabase(join(directory, `test-${databaseNumber}.sqlite`));
    app = newApp();
    return context.body(null, 204);
  })
  .get("/__test/sleeps", (context) => context.json(clock.sleeps))
  .get("/__test/clock", (context) => context.json({ now: clock.now().toISOString() }))
  .post("/__test/clock", async (context) => {
    const { now } = await context.req.json<{ now: string }>();
    clock.set(new Date(now));
    return context.body(null, 204);
  })
  // Records a list of responses. One control request for each list keeps the set-up of a test fast.
  .post("/__test/http-responses", async (context) => {
    const responses = await context.req.json<{ method: string; url: string; response: RecordedResponse }[]>();
    for (const { method, url, response } of responses) httpClient.respondTo(method, url, response);
    return context.body(null, 204);
  })
  .get("/__test/http-requests", (context) => context.json(httpClient.requests))
  // Runs the scheduled lineup check one time, as the timer does each hour, and waits for it.
  .post("/__test/lineup-check", async (context) => {
    await scheduledTask!();
    return context.body(null, 204);
  })
  // Adds a published festival with a lineup, without the admin pages. Each
  // artist gets an artist match. Each name in noMatch is marked "no match".
  // For tests that need a large lineup.
  .post("/__test/published-festivals", async (context) => {
    const festival = await context.req.json<PublishedFestivalRequest>();
    const added = addFestival(
      database,
      { ...festival, expectedGenres: [], page: "test" },
      { source: "clashfinder", page: "test", pageName: festival.name },
    );
    if (added.outcome !== "added") return context.text(`${festival.name} ${festival.year} exists.`, 400);
    await setLineup(added.id, festival);
    const published = publishFestival(database, added.id);
    if (published.outcome !== "published") return context.text(`The test server did not publish ${festival.name}.`, 500);
    return context.json({ id: added.id });
  })
  // Gives a festival a new lineup, as "Get the lineup again" and the artist matches do.
  // Each artist gets an artist match. Each name in noMatch is marked "no match".
  .post("/__test/published-festivals/:id/lineup", async (context) => {
    await setLineup(Number(context.req.param("id")), await context.req.json<LineupRequest>());
    return context.body(null, 204);
  });

async function setLineup(festivalId: number, { artists, noMatch }: LineupRequest): Promise<void> {
  const names = [...artists.map((artist) => artist.name), ...noMatch];
  const lineup = { entries: names.map((name) => ({ name })) };
  await getFestivalLineup(database, { getLineup: async () => ({ outcome: "got", lineup }) }, clock, festivalId);
  for (const { name, genres, trackIds, spotifyId, fallback, setlistFmAddress } of artists) {
    const artist = { id: `test-artist-${name}`, name, genres, ended: false, score: 100, votes: 1, aliases: [] };
    saveArtistMatch(database, clock, name, { kind: "artist", artist });
    if (spotifyId !== undefined) saveFoundSpotifyArtist(database, clock, artist.id, { artist: { id: spotifyId, name }, source: "musicbrainz" });
    if (trackIds !== undefined && trackIds.length > 0) {
      savePredictedSongs(database, artist.id, {
        trackIds,
        fallback: fallback === true,
        lookBackMonths: 18,
        calculatedAt: clock.now(),
        ...(setlistFmAddress === undefined ? {} : { setlistFmAddress }),
      });
    }
  }
  for (const name of noMatch) saveArtistMatch(database, clock, name, { kind: "no-match" });
}

// trackIds: the predicted songs of the artist. An artist without them has no predicted songs.
// spotifyId: the Spotify artist. fallback: the songs come from the Spotify search fallback.
// setlistFmAddress: the setlist.fm page of the artist.
interface TestArtist {
  name: string;
  genres: string[];
  trackIds?: string[];
  spotifyId?: string;
  fallback?: boolean;
  setlistFmAddress?: string;
}

interface LineupRequest {
  artists: TestArtist[];
  noMatch: string[];
}

interface PublishedFestivalRequest extends LineupRequest {
  name: string;
  year: number;
  startDate: string;
  endDate: string;
}

const server = serve(
  {
    port: Number(process.env.PORT ?? 0),
    fetch: (request) =>
      new URL(request.url).pathname.startsWith("/__test/") ? control.fetch(request) : app.fetch(request),
  },
  ({ port }) => {
    origin = `http://localhost:${port}`;
    app = newApp();
    console.log(`Test server listens on port ${port}.`);
  },
);

function stop(): void {
  server.close(() => {
    database.close();
    rmSync(directory, { recursive: true, force: true });
    process.exit(0);
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
