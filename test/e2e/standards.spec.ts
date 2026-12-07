// The standards test (STANDARDS.md section 5, step 2). It checks each page in
// the pages list for colour contrast (VS-05), page metadata (PB-04), placeholder
// text (CT-06), uppercase labels (VS-06), animation (IN-04, QA-05) and
// contractions in interface text (STE-05).
//
// Add each new page and each new page state to the pages list.
// Text that comes from a lineup source or from Spotify (for example an artist
// name) is not interface text. Put it in an element with the attribute
// data-external-text, and the text checks ignore it.
import { axe } from "./axe.ts";
import type { Page } from "@playwright/test";
import { recordedLineup } from "../support/download-app.ts";
import { slamDunkAppEventUrl } from "../../src/slam-dunk-app.ts";
import { eventResponse } from "../support/slam-dunk-app.ts";
import { bloodstockAppLineupUrl } from "../../src/http-client.ts";
import { bloodstock2025Response } from "../support/bloodstock-app.ts";
import { download2027Response, incorrectKeyResponse, unknownUserResponse } from "../support/clashfinder.ts";
import { busyResponse, musicbrainzIds } from "../support/musicbrainz.ts";
import { respondWithRecordedSetlistFm, setlistFmRecordedAt, setlistFmSetlistsUrl } from "../support/setlist-fm.ts";
import { quotaExceededResponse, spotifyArtistUrl, spotifyIds } from "../support/spotify.ts";
import { matchNames } from "./artist-match-steps.ts";
import { largeFestival, testTrackId } from "./large-lineup.ts";
import { expect, recorded, test, testAdmin, testUser, type Clashfinder, type MusicBrainz, type Spotify, type TestServer } from "./fixtures.ts";

interface StandardsPage {
  name: string;
  path: string;
  // The user that the test logs in before it opens the page. No user: the test does not log in.
  user?: typeof testUser;
  // Prepares the state of the page, after the log in.
  setUp?: (page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify, testServer: TestServer) => Promise<void>;
}

const downloadSearch =
  "/admin/festivals/new?name=Download&year=2027&startDate=2027-06-11&endDate=2027-06-13&expectedGenres=metal&search=";

// Adds Download 2027 with the Clashfinder page download27. The lineup response sets the result.
async function addDownload(page: Page, clashfinder: Clashfinder, lineup: typeof download2027Response): Promise<void> {
  await clashfinder.willGiveList();
  await clashfinder.willGiveLineup("download27", lineup);
  await page.goto(downloadSearch);
  await page.getByRole("radio", { name: "Download Festival 2027" }).check();
  await page.getByRole("button", { name: "Add the festival" }).click();
  await expect(page).toHaveURL(/added=/);
}

// Adds Download 2027 with its lineup, and waits for the MusicBrainz searches of its 10 names.
async function addDownloadAndSearch(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz): Promise<void> {
  await musicBrainz.willGiveRecordedResponses();
  await addDownload(page, clashfinder, download2027Response);
  await page.goto(artistMatches);
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Waiting for the MusicBrainz search.")).toHaveCount(0);
  }).toPass();
}

// Adds a published Download 2027 with 3 names, and runs the lineup check on the next
// day. The lineup response sets the result.
async function checkPublishedDownload(clashfinder: Clashfinder, testServer: TestServer, lineup: typeof download2027Response) {
  await testServer.addPublishedFestival({
    name: "Download",
    year: 2027,
    startDate: "2027-06-11",
    endDate: "2027-06-13",
    artists: ["Turnstile", "Evanescence", "Ghost"].map((name) => ({ name, genres: ["metal"] })),
    noMatch: [],
  });
  await clashfinder.willGiveLineup("test", lineup);
  await testServer.setTime(new Date("2027-01-16T07:00:00Z"));
  await testServer.runLineupCheck();
}

const artistMatches = "/admin/festivals/1/artist-matches";
// The lineup name IDs come from the order of the names in the Clashfinder export.
const theProdigy = 8;
const bringMeTheHorizon = 5;
const turnstile = 4;

// Matches "Turnstile" to Rage Against the Machine, and waits for its predicted songs
// with the long look-back mark (#14). The time is the time of the setlist.fm recording.
async function matchRageAgainstTheMachine(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify, testServer: TestServer) {
  await testServer.setTime(setlistFmRecordedAt);
  await testServer.respondToAll(recorded(respondWithRecordedSetlistFm));
  await spotify.willGiveRecordedArtists();
  await addDownloadAndSearch(page, clashfinder, musicBrainz);
  await page.goto(`${artistMatches}/${turnstile}?search=${encodeURIComponent("Rage Against the Machine")}`);
  await page.getByRole("radio", { name: "Rage Against the Machine", exact: true }).check();
  await page.getByRole("button", { name: "Save the match for Turnstile" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(/^Warning: fewer than 5 shows in the last 18 months/)).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

// Saves the match for Bring Me The Horizon, and waits for its predicted songs.
// The time is the time of the setlist.fm recording.
async function matchBringMeTheHorizon(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify, testServer: TestServer) {
  await testServer.setTime(setlistFmRecordedAt);
  await testServer.respondToAll(recorded(respondWithRecordedSetlistFm));
  await spotify.willGiveRecordedArtists();
  await addDownloadAndSearch(page, clashfinder, musicBrainz);
  await page.getByRole("button", { name: "Save the match for Bring Me The Horizon" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Predicted songs: 10 songs from setlists")).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

// Saves the match for The Prodigy, and waits for its Spotify artist.
async function matchTheProdigy(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify): Promise<void> {
  await spotify.willGiveRecordedArtists();
  await addDownloadAndSearch(page, clashfinder, musicBrainz);
  await page.getByRole("button", { name: "Save the match for The Prodigy" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Spotify artist: waiting")).toHaveCount(0);
  }).toPass();
}

// Adds Download 2027 and matches each lineup name. The test logs in the user after this.
async function matchDownload(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify): Promise<void> {
  await spotify.willGiveRecordedArtists();
  await addDownloadAndSearch(page, clashfinder, musicBrainz);
  await matchNames(page);
}

// Publishes Download 2027 as the admin, then logs in the user.
async function publishDownloadForUser(page: Page, clashfinder: Clashfinder, musicBrainz: MusicBrainz, spotify: Spotify): Promise<void> {
  await matchDownload(page, clashfinder, musicBrainz, spotify);
  await page.goto("/admin/festivals");
  await page.getByRole("button", { name: "Publish Download 2027" }).click();
  await expect(page.getByRole("heading", { name: "Published Download 2027" })).toBeVisible();
  await page.context().clearCookies();
  await spotify.willLogIn(testUser);
  await spotify.answerAuthorisation("agree");
  await page.goto("/log-in");
  await page.getByRole("button", { name: "Log in with Spotify" }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
}

const pages: StandardsPage[] = [
  { name: "Log in page", path: "/log-in" },
  { name: "Log in page, not on the allowlist", path: "/log-in?problem=not-on-allowlist" },
  { name: "Log in page, cancelled", path: "/log-in?problem=cancelled" },
  { name: "Log in page, failed", path: "/log-in?problem=failed" },
  { name: "Festivals page, empty state", path: "/", user: testUser },
  { name: "Page not found", path: "/no-such-page", user: testUser },
  {
    name: "Festivals page, a complete festival",
    path: "/",
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz, spotify, testServer) => {
      await publishDownloadForUser(page, clashfinder, musicBrainz, spotify);
      // Download 2027 is complete, so the page shows the section "Complete festivals".
      await testServer.setTime(new Date("2027-07-01T12:00:00Z"));
    },
  },
  {
    name: "Festival page",
    path: "/festivals/1",
    user: testAdmin,
    setUp: publishDownloadForUser,
  },
  {
    name: "Festival page, 150 artists",
    path: "/festivals/1",
    user: testUser,
    setUp: async (_page, _clashfinder, _musicBrainz, _spotify, testServer) => {
      await testServer.addPublishedFestival(largeFestival);
    },
  },
  {
    name: "Festival page, search without results",
    path: "/festivals/1?search=nobody",
    user: testUser,
    setUp: async (_page, _clashfinder, _musicBrainz, _spotify, testServer) => {
      await testServer.addPublishedFestival(largeFestival);
    },
  },
  {
    name: "Festival page, saved without JavaScript",
    path: "/festivals/1?saved",
    user: testUser,
    setUp: async (_page, _clashfinder, _musicBrainz, _spotify, testServer) => {
      await testServer.addPublishedFestival(largeFestival);
    },
  },
  {
    name: "Festival page, playlist made",
    path: "/festivals/1?playlist=made",
    user: testUser,
    setUp: makeLargePlaylist,
  },
  {
    name: "Festival page, new artists after a lineup change",
    path: "/festivals/1?new=1",
    user: testUser,
    setUp: async (page, clashfinder, musicBrainz, spotify, testServer) => {
      await makeLargePlaylist(page, clashfinder, musicBrainz, spotify, testServer);
      await changeLargeLineup(testServer);
    },
  },
  {
    name: "Festival page, playlist updated with changes",
    path: "/festivals/1?playlist=updated",
    user: testUser,
    setUp: async (page, clashfinder, musicBrainz, spotify, testServer) => {
      await makeLargePlaylist(page, clashfinder, musicBrainz, spotify, testServer);
      await changeLargeLineup(testServer);
      await page.goto("/festivals/1");
      await page.getByRole("button", { name: "Update the playlist" }).click();
      await expect(page.getByRole("heading", { name: "Updated the playlist Download 2027 in Spotify" })).toBeVisible();
    },
  },
  {
    name: "Festivals page, a festival with a playlist",
    path: "/",
    user: testUser,
    setUp: makeLargePlaylist,
  },
  { name: "Admin page for a user who is not the admin", path: "/admin/festivals", user: testUser },
  { name: "Manage festivals, empty state", path: "/admin/festivals", user: testAdmin },
  {
    name: "Manage festivals, festival added with its lineup",
    path: "/admin/festivals?added=1",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Manage festivals, festival added without a lineup",
    path: "/admin/festivals?added=1",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, incorrectKeyResponse),
  },
  {
    name: "Manage festivals, festival ready to publish",
    path: "/admin/festivals",
    user: testAdmin,
    setUp: matchDownload,
  },
  {
    name: "Manage festivals, festival published",
    path: "/admin/festivals?publish=1",
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz, spotify) => {
      await matchDownload(page, clashfinder, musicBrainz, spotify);
      await page.goto("/admin/festivals");
      await page.getByRole("button", { name: "Publish Download 2027" }).click();
    },
  },
  {
    name: "Manage festivals, festival not published",
    path: "/admin/festivals?publish=1",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Manage festivals, lineup check with new names",
    path: "/admin/festivals",
    user: testAdmin,
    setUp: (_page, clashfinder, _musicBrainz, _spotify, testServer) => checkPublishedDownload(clashfinder, testServer, download2027Response),
  },
  {
    name: "Manage festivals, lineup check failed",
    path: "/admin/festivals",
    user: testAdmin,
    setUp: (_page, clashfinder, _musicBrainz, _spotify, testServer) =>
      checkPublishedDownload(clashfinder, testServer, { status: 503, body: "Service unavailable" }),
  },
  {
    name: "Artist matches, new names after a lineup check",
    path: artistMatches,
    user: testAdmin,
    setUp: async (_page, clashfinder, musicBrainz, _spotify, testServer) => {
      await musicBrainz.willGiveRecordedResponses();
      await checkPublishedDownload(clashfinder, testServer, download2027Response);
    },
  },
  {
    name: "Change the lineup source",
    path: "/admin/festivals/1/lineup-source",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Change the lineup source, search results",
    path: "/admin/festivals/1/lineup-source?search=Download",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Manage festivals, lineup source changed",
    path: "/admin/festivals?source=1",
    user: testAdmin,
    setUp: (_page, clashfinder, _musicBrainz, _spotify, testServer) => checkPublishedDownload(clashfinder, testServer, download2027Response),
  },
  {
    name: "Change the lineup source, the Download app is the lineup source",
    path: "/admin/festivals/1/lineup-source",
    user: testAdmin,
    setUp: async (page, clashfinder, _musicBrainz, _spotify, testServer) => {
      await checkPublishedDownload(clashfinder, testServer, download2027Response);
      await testServer.respondToAll(recordedLineup.map(([url, response]) => ({ method: "GET", url, response })));
      await page.goto("/admin/festivals/1/lineup-source");
      await page.getByRole("button", { name: "Change the lineup source to the Download app" }).click();
      await expect(page).toHaveURL(/source=1/);
    },
  },
  {
    name: "Delete a festival, published with a playlist",
    path: "/admin/festivals/1/delete",
    user: testAdmin,
    setUp: makeLargePlaylist,
  },
  {
    name: "Manage festivals, after a deletion",
    path: "/admin/festivals?deleted=Download%202027",
    user: testAdmin,
  },
  {
    name: "Change the lineup source, the Slam Dunk app is the lineup source",
    path: "/admin/festivals/1/lineup-source",
    user: testAdmin,
    setUp: async (page, _clashfinder, _musicBrainz, _spotify, testServer) => {
      await testServer.addPublishedFestival({
        name: "Slam Dunk",
        year: 2026,
        startDate: "2026-05-23",
        endDate: "2026-05-24",
        artists: [{ name: "Good Charlotte", genres: ["pop punk"] }],
        noMatch: [],
      });
      await testServer.respondTo("GET", slamDunkAppEventUrl, eventResponse);
      await page.goto("/admin/festivals/1/lineup-source");
      await page.getByRole("button", { name: "Change the lineup source to the Slam Dunk app" }).click();
      await expect(page).toHaveURL(/source=1/);
    },
  },
  {
    name: "Change the lineup source, the Bloodstock app is the lineup source",
    path: "/admin/festivals/1/lineup-source",
    user: testAdmin,
    setUp: async (page, _clashfinder, _musicBrainz, _spotify, testServer) => {
      await testServer.addPublishedFestival({
        name: "Bloodstock",
        year: 2025,
        startDate: "2025-08-07",
        endDate: "2025-08-10",
        artists: [{ name: "Gojira", genres: ["metal"] }],
        noMatch: [],
      });
      await testServer.respondTo("GET", bloodstockAppLineupUrl, bloodstock2025Response);
      await page.goto("/admin/festivals/1/lineup-source");
      await page.getByRole("button", { name: "Change the lineup source to the Bloodstock app" }).click();
      await expect(page).toHaveURL(/source=1/);
    },
  },
  {
    name: "Change the expected genres, from Manage festivals",
    path: "/admin/festivals/1/expected-genres?from=festivals",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Change the expected genres, from Admin: artist matches",
    path: "/admin/festivals/1/expected-genres?from=artist-matches",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Manage festivals, expected genres changed",
    path: "/admin/festivals?genres=1",
    user: testAdmin,
    setUp: (page, clashfinder) => addDownload(page, clashfinder, download2027Response),
  },
  {
    name: "Admin: artist matches, expected genres changed, with a genre warning",
    path: `${artistMatches}?genres`,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz) => {
      await addDownloadAndSearch(page, clashfinder, musicBrainz);
      await page.getByRole("button", { name: "Save the match for The Prodigy" }).click();
      await expect(page.getByRole("heading", { name: "Matched The Prodigy to The Prodigy" })).toBeVisible();
    },
  },
  { name: "Add a festival", path: "/admin/festivals/new", user: testAdmin },
  { name: "Add a festival, problems", path: "/admin/festivals/new?search=", user: testAdmin },
  {
    name: "Add a festival, search results",
    path: downloadSearch,
    user: testAdmin,
    setUp: (_page, clashfinder) => clashfinder.willGiveList(),
  },
  {
    name: "Add a festival, search without results",
    path: "/admin/festivals/new?name=Glastonbury&search=",
    user: testAdmin,
    setUp: (_page, clashfinder) => clashfinder.willGiveList(),
  },
  {
    name: "Artist matches, searches complete",
    path: artistMatches,
    user: testAdmin,
    setUp: addDownloadAndSearch,
  },
  {
    name: "Artist matches, saved with a genre warning",
    path: `${artistMatches}?saved=${theProdigy}`,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz) => {
      await addDownloadAndSearch(page, clashfinder, musicBrainz);
      await page.getByRole("button", { name: "Save the match for The Prodigy" }).click();
      await expect(page.getByText("Warning: none of the expected genres").first()).toBeVisible();
    },
  },
  {
    name: "Artist matches, search stopped",
    path: artistMatches,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz) => {
      await musicBrainz.willGiveRecordedResponses();
      await musicBrainz.willGiveSearch("???", busyResponse);
      await addDownload(page, clashfinder, download2027Response);
      await page.goto(artistMatches);
      await expect(async () => {
        await page.reload();
        await expect(page.getByRole("button", { name: "Search again" })).toBeVisible();
      }).toPass();
    },
  },
  {
    name: "Artist match for one name",
    path: `${artistMatches}/${theProdigy}?search=Ghost`,
    user: testAdmin,
    setUp: addDownloadAndSearch,
  },
  {
    name: "Artist matches, Spotify artist set by hand",
    path: `${artistMatches}?spotify=${theProdigy}`,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz, spotify) => {
      await matchTheProdigy(page, clashfinder, musicBrainz, spotify);
      await page.goto(`${artistMatches}/${theProdigy}/spotify`);
      await page.getByLabel("Address of the Spotify artist").fill(`https://open.spotify.com/artist/${spotifyIds.parkwayDrive}`);
      await page.getByRole("button", { name: "Save the Spotify artist" }).click();
      await expect(page.getByText("set by hand")).toBeVisible();
    },
  },
  {
    name: "Artist matches, Spotify search stopped",
    path: artistMatches,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz, spotify, testServer) => {
      await spotify.willGiveRecordedArtists();
      await testServer.respondTo("GET", spotifyArtistUrl(spotifyIds.theProdigy), quotaExceededResponse);
      await addDownloadAndSearch(page, clashfinder, musicBrainz);
      await page.getByRole("button", { name: "Save the match for The Prodigy" }).click();
      await expect(async () => {
        await page.reload();
        await expect(page.getByRole("button", { name: "Find the Spotify artists again" })).toBeVisible();
      }).toPass();
    },
  },
  {
    name: "Artist matches, predicted songs",
    path: artistMatches,
    user: testAdmin,
    setUp: matchBringMeTheHorizon,
  },
  {
    name: "Predicted songs for one name",
    path: `${artistMatches}/${bringMeTheHorizon}/predicted-songs`,
    user: testAdmin,
    setUp: matchBringMeTheHorizon,
  },
  {
    name: "Artist matches, long look-back mark",
    path: artistMatches,
    user: testAdmin,
    setUp: matchRageAgainstTheMachine,
  },
  {
    name: "Predicted songs for one name, long look-back mark",
    path: `${artistMatches}/${turnstile}/predicted-songs`,
    user: testAdmin,
    setUp: matchRageAgainstTheMachine,
  },
  {
    name: "Artist matches, calculation of predicted songs stopped",
    path: artistMatches,
    user: testAdmin,
    setUp: async (page, clashfinder, musicBrainz, spotify, testServer) => {
      await spotify.willGiveRecordedArtists();
      await testServer.respondTo("GET", setlistFmSetlistsUrl(musicbrainzIds.bringMeTheHorizon, 1), { status: 403, body: "" });
      await addDownloadAndSearch(page, clashfinder, musicBrainz);
      await page.getByRole("button", { name: "Save the match for Bring Me The Horizon" }).click();
      await expect(async () => {
        await page.reload();
        await expect(page.getByRole("button", { name: "Calculate the predicted songs again" })).toBeVisible({ timeout: 1_000 });
      }).toPass();
    },
  },
  {
    name: "Spotify artist for one name",
    path: `${artistMatches}/${theProdigy}/spotify`,
    user: testAdmin,
    setUp: matchTheProdigy,
  },
  {
    name: "Add a festival, search failed",
    path: downloadSearch,
    user: testAdmin,
    setUp: (_page, clashfinder) => clashfinder.willGiveList(unknownUserResponse),
  },
];

// The motion inventory in docs/design-spec.md. Each entry is a CSS selector for
// an element that can have an animation or a transition. It is empty: the
// application has no animation.
const motionInventory: string[] = [];

const templateNames = /vite|react app|next\.js|create-|starter|template|untitled|^document$|localhost/i;

const placeholderText =
  /lorem ipsum|\bTODO\b|\bFIXME\b|\bTBD\b|\bXXX\b|placeholder|example\.(com|org)|your (company|name|logo)|\{\{|\}\}|\bundefined\b|\bNaN\b|\[object Object\]/i;

const contraction =
  /\b[a-z]+n['’]t\b|\b[a-z]+['’](re|ve|ll|d|m)\b|\b(it|that|there|what|here|who|where|let|he|she)['’]s\b/i;

// One test for each page state: the set-up and the log in are slow, so each page
// state gets them one time. Each check is a step. The checks use soft assertions,
// so that the result of each check shows when a different check fails.
for (const { name, path, user, setUp } of pages) {
  test(name, async ({ logIn, page, request, clashfinder, musicBrainz, spotify, testServer }) => {
    if (user) await logIn(user);
    if (setUp) await setUp(page, clashfinder, musicBrainz, spotify, testServer);
    await page.goto(path);

    await test.step("VS-05: text has sufficient colour contrast", async () => {
      const results = await axe(page).withRules(["color-contrast"]).analyze();
      expect.soft(results.violations, "Text with insufficient contrast").toEqual([]);
      // axe cannot measure some backgrounds, for example gradients and images.
      // Such text needs a check by a person, so the test fails.
      expect.soft(results.incomplete, "Text with a background that axe cannot measure").toEqual([]);
    });

    await test.step("PB-04: page metadata identifies the application", async () => {
      const title = await page.title();
      expect.soft(title).toMatch(/^.+ – Festival Playlist Maker$/);
      expect.soft(title).not.toMatch(templateNames);

      const description = await page.locator('meta[name="description"]').getAttribute("content");
      expect.soft(description?.length ?? 0, "The page needs a description").toBeGreaterThan(20);
      expect.soft(description).not.toMatch(templateNames);

      await expect.soft(page.locator("html")).toHaveAttribute("lang", "en-GB");

      const icon = await page.locator('link[rel="icon"]').getAttribute("href");
      expect.soft(icon, "The page needs a browser icon").toBeTruthy();
      if (!icon) return;
      const iconResponse = await request.get(icon);
      expect.soft(iconResponse.ok()).toBe(true);
      expect.soft(iconResponse.headers()["content-type"]).toMatch(/^image\//);
      expect.soft(await iconResponse.text()).toContain("Festival Playlist Maker");
    });

    await test.step("CT-06: the page has no placeholder text or generation comments", async () => {
      const texts = await interfaceText(page);
      expect.soft(texts.filter((text) => placeholderText.test(text)), "Placeholder text").toEqual([]);
      const comments = await page.evaluate(() => {
        const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
        const found: string[] = [];
        while (walker.nextNode()) found.push(walker.currentNode.nodeValue ?? "");
        return found;
      });
      expect.soft(comments, "HTML comments in the published page").toEqual([]);
    });

    await test.step("VS-06: no label has uppercase text with increased letter spacing", async () => {
      const uppercaseLabels = await page.evaluate(() =>
        [...document.body.querySelectorAll<HTMLElement>("*")]
          .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()))
          .filter((element) => {
            const style = getComputedStyle(element);
            const spaced = parseFloat(style.letterSpacing) > 0;
            const text = element.innerText.trim();
            const uppercase = style.textTransform === "uppercase" || (/[A-Z]{4}/.test(text) && text === text.toUpperCase());
            return spaced && uppercase;
          })
          .map((element) => element.outerHTML.slice(0, 120)),
      );
      expect.soft(uppercaseLabels).toEqual([]);
    });

    await test.step("IN-04: each animation is in the motion inventory", async () => {
      const unlisted = await page.evaluate((inventory) => {
        const listed = (element: Element) => inventory.some((selector) => element.matches(selector));
        const hasMotion = (element: Element) => {
          const style = getComputedStyle(element);
          const nonZero = (durations: string) => durations.split(",").some((duration) => parseFloat(duration) > 0);
          const animation = style.animationName !== "none" && nonZero(style.animationDuration);
          return animation || nonZero(style.transitionDuration);
        };
        return [...document.querySelectorAll("*")]
          .filter((element) => hasMotion(element) && !listed(element))
          .map((element) => element.outerHTML.slice(0, 120));
      }, motionInventory);
      expect.soft(unlisted, "Elements with an animation that is not in the motion inventory").toEqual([]);
    });

    await test.step("STE-05: interface text has no contractions", async () => {
      const texts = await interfaceText(page);
      expect.soft(texts.filter((text) => contraction.test(text)), "Contractions in interface text").toEqual([]);
    });

    // This step opens the page again with reduced motion, so it is the last step.
    await test.step("QA-05: no animation runs when the user sets reduced motion", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);

      const running = await page.evaluate(() =>
        document.getAnimations().map((animation) => String(animation.id || animation.constructor.name)),
      );
      expect.soft(running).toEqual([]);
    });
  });
}

// The text that the application wrote: visible text, text for assistive
// technology and the page metadata. Text from external services is not included.
async function interfaceText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const texts: string[] = [document.title];
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content");
    if (description) texts.push(description);

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, [data-external-text]")) continue;
      if (node.textContent!.trim()) texts.push(node.textContent!.trim());
    }

    for (const element of document.body.querySelectorAll("[alt], [title], [aria-label], [placeholder], input[value]")) {
      if (element.closest("[data-external-text]")) continue;
      for (const attribute of ["alt", "title", "aria-label", "placeholder", "value"]) {
        const value = element.getAttribute(attribute);
        if (value) texts.push(value);
      }
    }
    return texts;
  });
}

// Adds the festival with 150 artists, and makes the playlist of the user.
// The admin gets the lineup again: "Ghost" is cancelled, and two artists with long names are added.
async function changeLargeLineup(testServer: TestServer) {
  const added = ["A Very Long Artist Name That Wraps On A Narrow Screen", "Zeal Harbour"].map((name, index) => ({
    name,
    genres: ["hard rock"],
    trackIds: [0, 1].map((song) => testTrackId(200 + index, song)),
  }));
  await testServer.setLineup(1, {
    artists: [...largeFestival.artists.filter((artist) => artist.name !== "Ghost"), ...added],
    noMatch: largeFestival.noMatch,
  });
}

async function makeLargePlaylist(page: Page, _clashfinder: Clashfinder, _musicBrainz: MusicBrainz, spotify: Spotify, testServer: TestServer) {
  await testServer.addPublishedFestival(largeFestival);
  await spotify.willMakePlaylist();
  await page.goto("/festivals/1");
  await page.getByRole("button", { name: "Make the playlist" }).click();
  await expect(page.getByRole("heading", { name: "Made the playlist Download 2027 in Spotify" })).toBeVisible();
}
