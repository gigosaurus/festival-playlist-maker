import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { spotifyAuthoriseUrl, spotifyProfileUrl, spotifyTokenUrl } from "../../src/spotify-log-in.ts";
import { listResponse, signedExportUrl, signedListUrl } from "../support/clashfinder.ts";
import { recordedLineup } from "../support/download-app.ts";
import { slamDunkAppEventUrl } from "../../src/slam-dunk-app.ts";
import { eventResponse } from "../support/slam-dunk-app.ts";
import { bloodstockAppLineupUrl } from "../../src/http-client.ts";
import { winterGatheringResponse } from "../support/bloodstock-app.ts";
import type { RecordedResponse } from "../support/fake-http-client.ts";
import { musicbrainzSearchUrl, respondWithRecordedMusicBrainz } from "../support/musicbrainz.ts";
import { respondWithRecordedSetlistFm } from "../support/setlist-fm.ts";
import { playlistDescription } from "../../src/playlists.ts";
import { spotifyMyPlaylistsUrl, spotifyPlaylistItemsUrl } from "../../src/spotify.ts";
import { playlistItemsResponse, playlistMadeResponse, respondWithRecordedSpotify, testPlaylistId } from "../support/spotify.ts";
import {
  adminSpotifyUserId,
  spotifyNotOnAllowlistResponse,
  spotifyProfileResponse,
  spotifyTokenResponse,
} from "../support/test-settings.ts";

export interface TestServer {
  setTime(now: Date): Promise<void>;
  time(): Promise<Date>;
  // Stops the application and starts it again with the same database.
  restart(): Promise<void>;
  respondTo(method: string, url: string, response: RecordedResponse): Promise<void>;
  // Records each response with one control request.
  respondToAll(responses: TestResponse[]): Promise<void>;
  sentHttpRequests(): Promise<{ method: string; url: string; body?: string }[]>;
  // Each pause that the application asked the fake clock for, in milliseconds.
  sleeps(): Promise<number[]>;
  // Adds a published festival with artist matches, without the admin pages. Gives its ID.
  addPublishedFestival(festival: TestFestival): Promise<number>;
  // Runs the scheduled lineup check one time, and waits for it.
  runLineupCheck(): Promise<void>;
  // Gives the festival a new lineup, as "Get the lineup again" and the artist matches do.
  setLineup(festivalId: number, lineup: Pick<TestFestival, "artists" | "noMatch">): Promise<void>;
}

export interface TestResponse {
  method: string;
  url: string;
  response: RecordedResponse;
}

export interface TestFestival {
  name: string;
  year: number;
  startDate: string;
  endDate: string;
  // trackIds: the predicted songs of the artist. spotifyId: the Spotify artist.
  // fallback: the songs come from the Spotify search fallback. setlistFmAddress: the setlist.fm page of the artist.
  artists: { name: string; genres: string[]; trackIds?: string[]; spotifyId?: string; fallback?: boolean; setlistFmAddress?: string }[];
  // Lineup names marked "no match".
  noMatch: string[];
}

export interface Clashfinder {
  // The recorded list of pages, or a different response.
  willGiveList(response?: RecordedResponse): Promise<void>;
  willGiveLineup(page: string, response: RecordedResponse): Promise<void>;
}

export interface DownloadApp {
  // The recorded responses in test/fixtures/download-app/, with a different response for some addresses.
  willGiveRecordedLineup(changes?: Record<string, RecordedResponse>): Promise<void>;
}

export interface SlamDunkApp {
  // The recorded response in test/fixtures/slam-dunk-app/, or a different response.
  willGiveEvent(response?: RecordedResponse): Promise<void>;
}

export interface BloodstockApp {
  // The recorded response of the current festival of the app (Winter Gathering 2026) in
  // test/fixtures/bloodstock-app/, or a different response.
  willGiveLineup(response?: RecordedResponse): Promise<void>;
}

export interface MusicBrainz {
  // The genre list and each recorded search in test/fixtures/musicbrainz/.
  willGiveRecordedResponses(): Promise<void>;
  willGiveSearch(text: string, response: RecordedResponse): Promise<void>;
}

export interface SetlistFm {
  // Each recorded setlist page in test/fixtures/setlist-fm/.
  willGiveRecordedSetlists(): Promise<void>;
}

export interface SpotifyAccount {
  id: string;
  displayName: string;
}

export const testUser: SpotifyAccount = { id: "alex-on-allowlist", displayName: "Alex Example" };
export const testAdmin: SpotifyAccount = { id: adminSpotifyUserId, displayName: "Kit Admin" };

// What the person does on the Spotify authorisation page.
export type SpotifyAnswer = "agree" | "cancel";

export interface Spotify {
  // Prepares the fake Spotify for the next log in.
  willLogIn(account: SpotifyAccount): Promise<void>;
  willRefuseNotOnAllowlist(): Promise<void>;
  // An access token, and each recorded artist, search and track search in test/fixtures/spotify/.
  willGiveRecordedArtists(): Promise<void>;
  // Spotify makes the playlist "Download 2027" (testPlaylistId) and accepts its items.
  willMakePlaylist(): Promise<void>;
  // The browser cannot open Spotify in the tests. The fake authorisation page
  // sends the browser back to the application immediately, as Spotify does.
  answerAuthorisation(answer: SpotifyAnswer): Promise<void>;
}

// A fake for an external page that sends the browser back to the application.
// It gives the address that the external page sends the browser to, or undefined
// when it does not apply to the address.
type ExternalRedirect = (url: URL) => string | undefined;

interface ExternalRedirects {
  add(fake: ExternalRedirect): void;
  answer(url: URL): string | undefined;
}

// Each worker starts its own test server (test/support/test-server.ts) on a free
// port, so that the workers can run tests at the same time. Each test starts with
// reset fakes. The browser can load only pages and files from the test server of
// its worker. A request to a different host fails the test.
export const test = base.extend<{
  testServer: TestServer;
  spotify: Spotify;
  logIn: (account?: SpotifyAccount) => Promise<void>;
  clashfinder: Clashfinder;
  downloadApp: DownloadApp;
  slamDunkApp: SlamDunkApp;
  bloodstockApp: BloodstockApp;
  musicBrainz: MusicBrainz;
  setlistFm: SetlistFm;
  externalRedirects: ExternalRedirects;
  externalRequestGuard: void;
}, {
  testServerOrigin: string;
}>({
  testServerOrigin: [
    async ({}, use) => {
      const server = spawn(process.execPath, [fileURLToPath(new URL("../support/test-server.ts", import.meta.url))], { stdio: ["ignore", "pipe", "inherit"] });
      const port = await new Promise<string>((resolve, reject) => {
        server.once("exit", (code) => reject(new Error(`The test server stopped with exit code ${code}.`)));
        createInterface({ input: server.stdout }).on("line", (line) => {
          const match = /^Test server listens on port (\d+)\.$/.exec(line);
          if (match !== null) resolve(match[1]!);
        });
      });
      await use(`http://localhost:${port}`);
      const stopped = new Promise((resolve) => server.once("exit", resolve));
      server.kill("SIGTERM");
      await stopped;
    },
    { scope: "worker" },
  ],
  baseURL: async ({ testServerOrigin }, use) => {
    await use(testServerOrigin);
  },
  testServer: async ({ request }, use) => {
    await expectOk(request.post("/__test/reset"));
    await use({
      setTime: (now) => expectOk(request.post("/__test/clock", { data: { now: now.toISOString() } })),
      time: async () => new Date((await (await request.get("/__test/clock")).json()).now),
      restart: () => expectOk(request.post("/__test/restart")),
      respondTo: (method, url, response) => expectOk(request.post("/__test/http-responses", { data: [{ method, url, response }] })),
      respondToAll: (responses) => expectOk(request.post("/__test/http-responses", { data: responses })),
      sentHttpRequests: async () => (await request.get("/__test/http-requests")).json(),
      sleeps: async () => (await request.get("/__test/sleeps")).json(),
      addPublishedFestival: async (festival) => {
        const response = await request.post("/__test/published-festivals", { data: festival });
        expect(response.ok(), await response.text()).toBe(true);
        return (await response.json()).id;
      },
      runLineupCheck: () => expectOk(request.post("/__test/lineup-check")),
      setLineup: (festivalId, lineup) => expectOk(request.post(`/__test/published-festivals/${festivalId}/lineup`, { data: lineup })),
    });
  },
  clashfinder: async ({ testServer }, use) => {
    await use({
      willGiveList: (response = listResponse) => testServer.respondTo("GET", signedListUrl, response),
      willGiveLineup: (page, response) => testServer.respondTo("GET", signedExportUrl(page), response),
    });
  },
  downloadApp: async ({ testServer }, use) => {
    await use({
      willGiveRecordedLineup: async (changes = {}) => {
        await testServer.respondToAll(recordedLineup.map(([url, response]) => ({ method: "GET", url, response: changes[url] ?? response })));
      },
    });
  },
  slamDunkApp: async ({ testServer }, use) => {
    await use({ willGiveEvent: (response = eventResponse) => testServer.respondTo("GET", slamDunkAppEventUrl, response) });
  },
  bloodstockApp: async ({ testServer }, use) => {
    await use({ willGiveLineup: (response = winterGatheringResponse) => testServer.respondTo("GET", bloodstockAppLineupUrl, response) });
  },
  musicBrainz: async ({ testServer }, use) => {
    await use({
      willGiveRecordedResponses: async () => {
        await testServer.respondToAll(recorded(respondWithRecordedMusicBrainz));
      },
      willGiveSearch: (text, response) => testServer.respondTo("GET", musicbrainzSearchUrl(text), response),
    });
  },
  setlistFm: async ({ testServer }, use) => {
    await use({
      willGiveRecordedSetlists: async () => {
        await testServer.respondToAll(recorded(respondWithRecordedSetlistFm));
      },
    });
  },
  spotify: async ({ testServer, externalRedirects }, use) => {
    await use({
      willLogIn: async (account) => {
        await testServer.respondToAll([
          { method: "POST", url: spotifyTokenUrl, response: spotifyTokenResponse() },
          { method: "GET", url: spotifyProfileUrl, response: spotifyProfileResponse(account.id, account.displayName) },
        ]);
      },
      willRefuseNotOnAllowlist: async () => {
        await testServer.respondToAll([
          { method: "POST", url: spotifyTokenUrl, response: spotifyTokenResponse() },
          { method: "GET", url: spotifyProfileUrl, response: spotifyNotOnAllowlistResponse },
        ]);
      },
      willGiveRecordedArtists: async () => {
        await testServer.respondToAll(recorded(respondWithRecordedSpotify));
      },
      willMakePlaylist: async () => {
        await testServer.respondToAll([
          { method: "POST", url: spotifyTokenUrl, response: spotifyTokenResponse() },
          { method: "POST", url: spotifyMyPlaylistsUrl, response: playlistMadeResponse("Download 2027", playlistDescription, testUser.id) },
          { method: "PUT", url: spotifyPlaylistItemsUrl(testPlaylistId), response: playlistItemsResponse(200) },
          { method: "POST", url: spotifyPlaylistItemsUrl(testPlaylistId), response: playlistItemsResponse(201) },
        ]);
      },
      answerAuthorisation: async (answer) => {
        externalRedirects.add((url) => (url.href.startsWith(`${spotifyAuthoriseUrl}?`) ? callback(url, answer) : undefined));
      },
    });
  },
  logIn: async ({ page, spotify }, use) => {
    await use(async (account = testUser) => {
      await spotify.willLogIn(account);
      await spotify.answerAuthorisation("agree");
      await page.goto("/log-in");
      await page.getByRole("button", { name: "Log in with Spotify" }).click();
      await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
    });
  },
  externalRedirects: async ({}, use) => {
    const fakes: ExternalRedirect[] = [];
    await use({ add: (fake) => fakes.push(fake), answer: (url) => fakes.map((fake) => fake(url)).find(Boolean) });
  },
  externalRequestGuard: [
    async ({ page, baseURL, externalRedirects }, use) => {
      const allowedOrigin = new URL(baseURL!).origin;
      const blocked: string[] = [];
      await page.route(
        () => true,
        async (route) => {
          const url = new URL(route.request().url());
          if (url.protocol === "data:") return route.fallback();
          if (url.href === spotifyIframeApiAddress) return route.fulfill({ contentType: "text/javascript", body: fakeSpotifyIframeApi });
          // The Spotify embed player is a page in an iframe. The fake gives the track ID as the page text.
          if (url.href.startsWith(spotifyEmbedPrefix)) {
            const id = url.pathname.split("/").pop();
            return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><title>Spotify player</title><p>Track ${id}</p></html>` });
          }
          if (url.origin !== allowedOrigin) {
            blocked.push(url.href);
            return route.abort("blockedbyclient");
          }
          // Playwright does not route the request after a redirect. This guard
          // therefore examines each redirect from the application.
          const response = await route.fetch({ maxRedirects: 0 });
          const location = response.headers()["location"];
          const target = location === undefined ? undefined : new URL(location, url);
          if (target === undefined || target.origin === allowedOrigin) return route.fulfill({ response });
          const answer = externalRedirects.answer(target);
          if (answer === undefined) {
            blocked.push(target.href);
            return route.abort("blockedbyclient");
          }
          return route.fulfill({ response, headers: { ...response.headers(), location: answer } });
        },
      );
      await use();
      expect(blocked, "The page sent requests to an external host").toEqual([]);
    },
    { auto: true },
  ],
});

const spotifyEmbedPrefix = "https://open.spotify.com/embed/track/";
const spotifyIframeApiAddress = "https://open.spotify.com/embed/iframe-api/v1";

// A fake of the Spotify iFrame API, with the methods and the event that the Festival page uses.
// Each controller loads the fake embed player page of its track. A test calls
// window.fakeSpotifyEmbed.update(data) to send a "playback_update" event to the open
// player, and reads window.fakeSpotifyEmbed.played for the track URIs that got "play".
const fakeSpotifyIframeApi = `(() => {
  const controllers = [];
  const played = [];
  const api = {
    createController(target, options, callback) {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("width", options.width);
      iframe.setAttribute("height", String(options.height));
      const listeners = [];
      let uri = "";
      const controller = {
        iframeElement: iframe,
        loadUri(next) {
          uri = next;
          iframe.src = "${spotifyEmbedPrefix}" + next.split(":").pop();
        },
        play() { played.push(uri); },
        destroy() {
          iframe.remove();
          controllers.splice(controllers.indexOf(controller), 1);
        },
        addListener(name, listener) { if (name === "playback_update") listeners.push(listener); },
        update(data) { for (const listener of listeners) listener({ data }); },
      };
      controller.loadUri(options.uri);
      target.replaceWith(iframe);
      controllers.push(controller);
      setTimeout(() => callback(controller), 0);
    },
  };
  window.fakeSpotifyEmbed = { controllers, played, update: (data) => controllers.forEach((each) => each.update(data)) };
  setTimeout(() => window.onSpotifyIframeApiReady(api), 0);
})();`;

// The Spotify authorisation page sends the browser back to the redirect URI.
function callback(authorisation: URL, answer: SpotifyAnswer): string {
  const target = new URL(authorisation.searchParams.get("redirect_uri")!);
  target.searchParams.set("state", authorisation.searchParams.get("state")!);
  if (answer === "agree") target.searchParams.set("code", "fake-authorisation-code");
  else target.searchParams.set("error", "access_denied");
  return target.href;
}

// The responses that a recorded-response function of test/support/ gives.
export function recorded(respondWith: (respond: (method: string, url: string, response: RecordedResponse) => void) => void): TestResponse[] {
  const responses: TestResponse[] = [];
  respondWith((method, url, response) => responses.push({ method, url, response }));
  return responses;
}

async function expectOk(response: Promise<{ ok(): boolean; status(): number }>): Promise<void> {
  const result = await response;
  expect(result.ok(), `The test server control request gave status ${result.status()}`).toBe(true);
}

export { expect };
