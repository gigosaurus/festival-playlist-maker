import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { download2027Response, signedExportUrl } from "../support/clashfinder.ts";
import { downloadAppStagesUrl } from "../../src/download-app.ts";
import { formatDateRange } from "../../src/pages/format.ts";
import { event2027Response } from "../support/slam-dunk-app.ts";
import { bloodstock2025Response } from "../support/bloodstock-app.ts";
import { expect, test, testAdmin, testUser, type TestServer } from "./fixtures.ts";

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return results.violations;
}

// A published Download 2027 with 3 artists. Its lineup source is the Clashfinder page "test".
// The lineup is from 15 January 2027 at 12:00, the default time of the fake clock.
function addDownload(testServer: TestServer): Promise<number> {
  return testServer.addPublishedFestival({
    name: "Download",
    year: 2027,
    startDate: "2027-06-11",
    endDate: "2027-06-13",
    artists: ["Turnstile", "Evanescence", "Ghost"].map((name) => ({ name, genres: ["metal"] })),
    noMatch: [],
  });
}

// A published Bloodstock festival with 2 artists. Its lineup source is the Clashfinder page "test".
// The recorded Bloodstock app responses have Bloodstock Open Air 2025 and Winter Gathering 2026.
function addBloodstock(testServer: TestServer, year: number): Promise<number> {
  return testServer.addPublishedFestival({
    name: "Bloodstock",
    year,
    startDate: `${year}-08-07`,
    endDate: `${year}-08-10`,
    artists: ["Gojira", "Ghost"].map((name) => ({ name, genres: ["metal"] })),
    noMatch: [],
  });
}

// A published Slam Dunk festival with 2 artists. Its lineup source is the Clashfinder page "test".
// The recorded Slam Dunk app responses have the 2026 festival and the 2027 festival.
function addSlamDunk(testServer: TestServer, year: number): Promise<number> {
  return testServer.addPublishedFestival({
    name: "Slam Dunk",
    year,
    startDate: `${year}-05-23`,
    endDate: `${year}-05-24`,
    artists: ["Good Charlotte", "Knocked Loose"].map((name) => ({ name, genres: ["pop punk"] })),
    noMatch: [],
  });
}

async function exportRequests(testServer: TestServer, page: string): Promise<number> {
  return (await testServer.sentHttpRequests()).filter((request) => request.url === signedExportUrl(page)).length;
}

test.describe("admin", () => {
  test.beforeEach(async ({ logIn }) => {
    await logIn(testAdmin);
  });

  test("the daily lineup check gets new names, and the admin opens them on Admin: artist matches", async ({
    page,
    clashfinder,
    musicBrainz,
    testServer,
  }) => {
    await musicBrainz.willGiveRecordedResponses();
    await addDownload(testServer);
    // The Clashfinder page has 10 names: Turnstile and Evanescence, and 8 new names. Ghost is not on it.
    await clashfinder.willGiveLineup("test", download2027Response);

    // On the same day as the lineup, the check sends no request.
    await testServer.runLineupCheck();
    expect(await exportRequests(testServer, "test")).toBe(0);

    await testServer.setTime(new Date("2027-01-16T07:00:00Z"));
    await testServer.runLineupCheck();
    expect(await exportRequests(testServer, "test")).toBe(1);

    await page.goto("/admin/festivals");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival.locator(".status-label")).toHaveText("Published");
    await expect(festival).toContainText("10 lineup names, from 16 January 2027 at 07:00");
    await expect(festival).toContainText(/Lineup check\s*Each day until the festival starts/);
    const change = festival.locator(".facts div", { hasText: "Last lineup change" });
    await expect(change).toContainText("16 January 2027 at 07:00");
    await expect(change).toContainText(/8 new names:\s*\?\?\?, Blink 182, Bring Me The Horizon, Faith No More,/);
    await expect(change).toContainText(/1 removed name:\s*Ghost/);
    await expect(festival).toContainText("8 lineup names have no artist match.");
    expect(await axeViolations(page)).toEqual([]);

    // A second check on the same day sends no request.
    await testServer.setTime(new Date("2027-01-16T20:00:00Z"));
    await testServer.runLineupCheck();
    expect(await exportRequests(testServer, "test")).toBe(1);

    await festival.getByRole("link", { name: "Bring Me The Horizon" }).click();
    await expect(page).toHaveURL(/\/admin\/festivals\/1\/artist-matches#name-\d+$/);
    const name = page.getByRole("article", { name: "Bring Me The Horizon New" });
    await expect(name).toBeVisible();
    await expect(name).toBeInViewport();
    // A name that was on the lineup before the check has no badge.
    await expect(page.locator(".matched-lineup-name", { hasText: "Turnstile" })).not.toContainText("New");
    expect(await axeViolations(page)).toEqual([]);
  });

  test("a lineup source failure in the check shows the cause, and the festival keeps its lineup", async ({
    page,
    clashfinder,
    testServer,
  }) => {
    await addDownload(testServer);
    await clashfinder.willGiveLineup("test", { status: 503, body: "Service unavailable" });
    await testServer.setTime(new Date("2027-01-16T07:00:00Z"));

    await testServer.runLineupCheck();

    await page.goto("/admin/festivals");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival).toContainText("3 lineup names, from 15 January 2027 at 12:00");
    await expect(festival).toContainText("The application did not get the lineup on 16 January 2027 at 07:00.");
    await expect(festival).toContainText('Clashfinder did not give the page "test" (status 503).');
    await expect(festival).toContainText("The festival keeps its previous lineup.");
    await expect(festival).not.toContainText("Last lineup change");
    await expect(festival.locator(".status-label")).toHaveText("Published");
  });

  test("the admin changes the lineup source, and the application gets the lineup from the new page", async ({
    page,
    clashfinder,
    testServer,
  }) => {
    await addDownload(testServer);
    await clashfinder.willGiveList();
    await clashfinder.willGiveLineup("download27", download2027Response);
    await page.goto("/admin/festivals");

    await page.getByRole("link", { name: "Change the lineup source of Download 2027" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Change the lineup source of Download 2027");
    await expect(page.getByLabel("Name or address of the Clashfinder page")).toHaveValue("Download");
    await expect(page.getByRole("button", { name: "Change the lineup source", exact: true })).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);

    await page.getByRole("button", { name: "Search Clashfinder" }).click();
    await expect(page).toHaveURL(/\/admin\/festivals\/1\/lineup-source\?search=Download$/);

    // The admin selects the action before a choice.
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();
    await expect(page).toHaveTitle("Error: Change the lineup source of Download 2027 – Festival Playlist Maker");
    await expect(page.getByRole("region", { name: "Correct the problem to change the lineup source" })).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);

    await page.getByRole("radio", { name: "Download Festival 2027" }).check();
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();

    await expect(page).toHaveURL("/admin/festivals?source=1");
    const notice = page.getByRole("region", { name: "Changed the lineup source of Download 2027" });
    await expect(notice).toContainText("Got 10 lineup names from Clashfinder. The lineup check found 8 new names and 1 removed name.");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival.getByRole("link", { name: "Download Festival 2027" })).toHaveAttribute(
      "href",
      "https://clashfinder.com/s/download27/",
    );
    await expect(festival.locator(".status-label")).toHaveText("Published");
    expect(await axeViolations(page)).toEqual([]);

    // The next lineup check uses the new page.
    await testServer.setTime(new Date("2027-01-16T07:00:00Z"));
    await testServer.runLineupCheck();
    expect(await exportRequests(testServer, "download27")).toBe(2);
    expect(await exportRequests(testServer, "test")).toBe(0);
  });

  test("the change of the lineup source fails, and the festival keeps its lineup", async ({ page, clashfinder, testServer }) => {
    await addDownload(testServer);
    await clashfinder.willGiveList();
    await clashfinder.willGiveLineup("download27", { status: 503, body: "Service unavailable" });

    await page.goto("/admin/festivals/1/lineup-source?search=Download");
    await page.getByRole("radio", { name: "Download Festival 2027" }).check();
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();

    const notice = page.getByRole("region", { name: "Changed the lineup source of Download 2027" });
    await expect(notice).toContainText("The application did not get the lineup from the new source. The cause is with the festival in the list.");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival).toContainText("3 lineup names, from 15 January 2027 at 12:00");
    await expect(festival).toContainText('Clashfinder did not give the page "download27" (status 503).');
  });

  test("the admin chooses the Download app as the lineup source, and then changes back to Clashfinder", async ({
    page,
    clashfinder,
    downloadApp,
    testServer,
  }) => {
    await addDownload(testServer);
    await downloadApp.willGiveRecordedLineup();
    await page.goto("/admin/festivals/1/lineup-source");

    await expect(page.getByRole("heading", { level: 2, name: "New lineup source: Download app" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Change the lineup source to the Download app" }).click();

    await expect(page).toHaveURL("/admin/festivals?source=1");
    const notice = page.getByRole("region", { name: "Changed the lineup source of Download 2027" });
    await expect(notice).toContainText("Got 101 lineup names from the Download app.");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival.locator(".facts div", { hasText: "Lineup source" }).first()).toContainText("Download app");
    await expect(festival).toContainText("101 lineup names, from 15 January 2027 at 12:00");
    // The application sends the requests one at a time, with a pause between them.
    expect((await testServer.sentHttpRequests()).filter((request) => request.url.startsWith("https://app.appmiral.com/")).length).toBe(4);

    // The admin gets the lineup again from the same source.
    await page.goto("/admin/festivals/1/lineup-source");
    await expect(page.getByRole("heading", { level: 2, name: "Download app", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Get the lineup from the Download app again" }).click();
    await expect(page.getByRole("region", { name: "Got the lineup of Download 2027" })).toContainText("101 lineup names from the Download app.");

    // Clashfinder stays the fallback.
    await clashfinder.willGiveList();
    await clashfinder.willGiveLineup("download27", download2027Response);
    await page.goto("/admin/festivals/1/lineup-source?search=Download");
    await page.getByRole("radio", { name: "Download Festival 2027" }).check();
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();
    await expect(page.getByRole("region", { name: "Changed the lineup source of Download 2027" })).toContainText(
      "Got 10 lineup names from Clashfinder.",
    );
    await expect(festival.getByRole("link", { name: "Download Festival 2027" })).toHaveAttribute("href", "https://clashfinder.com/s/download27/");
  });

  test("a Download app failure shows the cause, and the festival keeps its lineup", async ({ page, downloadApp, testServer }) => {
    await addDownload(testServer);
    await downloadApp.willGiveRecordedLineup({ [downloadAppStagesUrl]: { status: 503, body: "Service unavailable" } });

    await page.goto("/admin/festivals/1/lineup-source");
    await page.getByRole("button", { name: "Change the lineup source to the Download app" }).click();

    const notice = page.getByRole("region", { name: "Changed the lineup source of Download 2027" });
    await expect(notice).toContainText("The application did not get the lineup from the new source.");
    const festival = page.getByRole("article", { name: "Download 2027" });
    await expect(festival).toContainText("3 lineup names, from 15 January 2027 at 12:00");
    await expect(festival).toContainText("The Download app API did not give the stages (status 503).");
  });

  test("the admin chooses the Slam Dunk app as the lineup source, and then changes back to Clashfinder", async ({
    page,
    clashfinder,
    slamDunkApp,
    testServer,
  }) => {
    await addSlamDunk(testServer, 2026);
    await slamDunkApp.willGiveEvent();
    await testServer.setTime(new Date("2027-01-16T07:00:00Z"));
    await page.goto("/admin/festivals/1/lineup-source");

    await expect(page.getByRole("heading", { level: 2, name: "New lineup source: Slam Dunk app" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "New lineup source: Download app" })).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Change the lineup source to the Slam Dunk app" }).click();

    await expect(page).toHaveURL("/admin/festivals?source=1");
    const notice = page.getByRole("region", { name: "Changed the lineup source of Slam Dunk 2026" });
    // The app gives the names in capital letters, so "Good Charlotte" from Clashfinder is a removed name.
    await expect(notice).toContainText("Got 50 lineup names from the Slam Dunk app. The lineup check found 50 new names and 2 removed names.");
    const festival = page.getByRole("article", { name: "Slam Dunk 2026" });
    await expect(festival.locator(".facts div", { hasText: "Lineup source" }).first()).toContainText("Slam Dunk app");
    await expect(festival).toContainText("50 lineup names, from 16 January 2027 at 07:00");

    // The admin gets the lineup again on the next day. The application sends the ETag,
    // and status 304 keeps the lineup. The notice does not repeat the earlier change.
    await slamDunkApp.willGiveEvent({ status: 304 });
    await testServer.setTime(new Date("2027-01-17T07:00:00Z"));
    await page.goto("/admin/festivals/1/lineup-source");
    await expect(page.getByRole("heading", { level: 2, name: "Slam Dunk app", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Get the lineup from the Slam Dunk app again" }).click();
    await expect(page.getByRole("region", { name: "Got the lineup of Slam Dunk 2026" })).toHaveText(
      /^\s*Got the lineup of Slam Dunk 2026\s*50 lineup names from the Slam Dunk app\.\s*$/,
    );
    await expect(festival).toContainText("50 lineup names, from 17 January 2027 at 07:00");
    const appRequests = (await testServer.sentHttpRequests()).filter((request) => request.url.startsWith("https://services2.festyvent.com/"));
    expect(appRequests.length).toBe(2);

    // Clashfinder stays the fallback.
    await clashfinder.willGiveList();
    await clashfinder.willGiveLineup("download27", download2027Response);
    await page.goto("/admin/festivals/1/lineup-source?search=Download");
    await page.getByRole("radio", { name: "Download Festival 2027" }).check();
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();
    await expect(page.getByRole("region", { name: "Changed the lineup source of Slam Dunk 2026" })).toContainText(
      "Got 10 lineup names from Clashfinder.",
    );
  });

  test("the Slam Dunk app without the lineup of the festival year shows the cause, and the festival keeps its lineup", async ({
    page,
    slamDunkApp,
    testServer,
  }) => {
    await addSlamDunk(testServer, 2027);
    await slamDunkApp.willGiveEvent();

    await page.goto("/admin/festivals/1/lineup-source");
    await page.getByRole("button", { name: "Change the lineup source to the Slam Dunk app" }).click();

    const notice = page.getByRole("region", { name: "Changed the lineup source of Slam Dunk 2027" });
    await expect(notice).toContainText("The application did not get the lineup from the new source.");
    const festival = page.getByRole("article", { name: "Slam Dunk 2027" });
    await expect(festival).toContainText("2 lineup names, from 15 January 2027 at 12:00");
    await expect(festival).toContainText(
      `The Slam Dunk app has the festival of ${formatDateRange("2026-05-23", "2026-05-24")}, not the 2027 festival. The app does not have the 2027 lineup yet.`,
    );
    expect(await axeViolations(page)).toEqual([]);
  });

  test("the Slam Dunk app before the timetable gives the artists on its artist tab", async ({ page, slamDunkApp, testServer }) => {
    await addSlamDunk(testServer, 2027);
    await slamDunkApp.willGiveEvent(event2027Response);
    await testServer.setTime(new Date("2027-01-16T07:00:00Z"));

    await page.goto("/admin/festivals/1/lineup-source");
    await page.getByRole("button", { name: "Change the lineup source to the Slam Dunk app" }).click();

    const notice = page.getByRole("region", { name: "Changed the lineup source of Slam Dunk 2027" });
    await expect(notice).toContainText("Got 48 lineup names from the Slam Dunk app. The lineup check found 48 new names and 2 removed names.");
    const festival = page.getByRole("article", { name: "Slam Dunk 2027" });
    await expect(festival).toContainText("48 lineup names, from 16 January 2027 at 07:00");
    expect(await axeViolations(page)).toEqual([]);
  });

  test("the admin chooses the Bloodstock app as the lineup source, and then changes back to Clashfinder", async ({
    page,
    clashfinder,
    bloodstockApp,
    testServer,
  }) => {
    await addBloodstock(testServer, 2025);
    await bloodstockApp.willGiveLineup(bloodstock2025Response);
    await testServer.setTime(new Date("2025-07-01T07:00:00Z"));
    await page.goto("/admin/festivals/1/lineup-source");

    await expect(page.getByRole("heading", { level: 2, name: "New lineup source: Bloodstock app" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "New lineup source: Slam Dunk app" })).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Change the lineup source to the Bloodstock app" }).click();

    await expect(page).toHaveURL("/admin/festivals?source=1");
    const notice = page.getByRole("region", { name: "Changed the lineup source of Bloodstock 2025" });
    // "Gojira" is also on the Clashfinder page, so it is not a new name.
    await expect(notice).toContainText("Got 154 lineup names from the Bloodstock app. The lineup check found 153 new names and 1 removed name.");
    const festival = page.getByRole("article", { name: "Bloodstock 2025" });
    await expect(festival.locator(".facts div", { hasText: "Lineup source" }).first()).toContainText("Bloodstock app");
    await expect(festival).toContainText("154 lineup names, from 1 July 2025 at 08:00");

    // The admin gets the lineup again on the next day. The response has no ETag, so the
    // application gets all of it. The notice does not repeat the earlier change.
    await testServer.setTime(new Date("2025-07-02T07:00:00Z"));
    await page.goto("/admin/festivals/1/lineup-source");
    await expect(page.getByRole("heading", { level: 2, name: "Bloodstock app", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Get the lineup from the Bloodstock app again" }).click();
    await expect(page.getByRole("region", { name: "Got the lineup of Bloodstock 2025" })).toHaveText(
      /^\s*Got the lineup of Bloodstock 2025\s*154 lineup names from the Bloodstock app\.\s*$/,
    );
    await expect(festival).toContainText("154 lineup names, from 2 July 2025 at 08:00");
    const appRequests = (await testServer.sentHttpRequests()).filter((request) => request.url.startsWith("https://pt91kkfvwc.execute-api."));
    expect(appRequests.length).toBe(2);

    // Clashfinder stays the fallback.
    await clashfinder.willGiveList();
    await clashfinder.willGiveLineup("download27", download2027Response);
    await page.goto("/admin/festivals/1/lineup-source?search=Download");
    await page.getByRole("radio", { name: "Download Festival 2027" }).check();
    await page.getByRole("button", { name: "Change the lineup source", exact: true }).click();
    await expect(page.getByRole("region", { name: "Changed the lineup source of Bloodstock 2025" })).toContainText(
      "Got 10 lineup names from Clashfinder.",
    );
  });

  test("the Bloodstock app with a different festival shows the cause, and the festival keeps its lineup", async ({
    page,
    bloodstockApp,
    testServer,
  }) => {
    await addBloodstock(testServer, 2027);
    // On 30 November 2026, the current festival of the app is Winter Gathering 2026.
    await bloodstockApp.willGiveLineup();

    await page.goto("/admin/festivals/1/lineup-source");
    await page.getByRole("button", { name: "Change the lineup source to the Bloodstock app" }).click();

    const notice = page.getByRole("region", { name: "Changed the lineup source of Bloodstock 2027" });
    await expect(notice).toContainText("The application did not get the lineup from the new source.");
    const festival = page.getByRole("article", { name: "Bloodstock 2027" });
    await expect(festival).toContainText("2 lineup names, from 15 January 2027 at 12:00");
    await expect(festival).toContainText(
      "The Bloodstock app has Winter Gathering 2026 (5 December 2026), not Bloodstock 2027. The app does not have the lineup of Bloodstock 2027 yet.",
    );
    expect(await axeViolations(page)).toEqual([]);
  });

  test("a festival that is not Download, Slam Dunk or Bloodstock has no festival app choice", async ({ page, testServer }) => {
    await testServer.addPublishedFestival({
      name: "Wacken Open Air",
      year: 2027,
      startDate: "2027-07-29",
      endDate: "2027-07-31",
      artists: [{ name: "Ghost", genres: ["metal"] }],
      noMatch: [],
    });
    await page.goto("/admin/festivals/1/lineup-source");
    await expect(page.getByRole("heading", { name: "New lineup source: Download app" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "New lineup source: Slam Dunk app" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "New lineup source: Bloodstock app" })).toHaveCount(0);

    const origin = new URL(page.url()).origin;
    for (const source of ["download-app", "slam-dunk-app", "bloodstock-app"]) {
      const post = await page.request.post("/admin/festivals/1/lineup-source", { form: { source }, headers: { origin } });
      expect(post.status()).toBe(400);
    }
  });
});

test("a user who is not the admin cannot change the lineup source", async ({ page, logIn, testServer }) => {
  await addDownload(testServer);
  await logIn(testUser);

  const response = await page.goto("/admin/festivals/1/lineup-source");
  const origin = new URL(page.url()).origin;
  const post = await page.request.post("/admin/festivals/1/lineup-source", { form: { page: "download27" }, headers: { origin } });

  expect(response?.status()).toBe(403);
  expect(post.status()).toBe(403);
});
