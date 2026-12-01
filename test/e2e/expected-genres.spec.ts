import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { download2027Response } from "../support/clashfinder.ts";
import { waitForSearches } from "./artist-match-steps.ts";
import { expect, test, testAdmin, testUser, type Clashfinder, type TestServer } from "./fixtures.ts";

// Change the expected genres of a festival (#31).

// Adds Download 2027 with the expected genres "metal, hard rock" and the Clashfinder page download27 (10 lineup names).
async function addDownload(page: Page, clashfinder: Clashfinder): Promise<void> {
  await clashfinder.willGiveList();
  await clashfinder.willGiveLineup("download27", download2027Response);
  await page.goto(
    "/admin/festivals/new?name=Download&year=2027&startDate=2027-06-11&endDate=2027-06-13&expectedGenres=metal,+hard+rock&search=Download",
  );
  await page.getByRole("radio", { name: "Download Festival 2027" }).check();
  await page.getByRole("button", { name: "Add the festival" }).click();
  await expect(page).toHaveURL(/added=/);
}

// The Spotify artists and the predicted songs of a new match also send MusicBrainz
// requests in the background. The test waits until each queue is complete or stopped:
// then the page shows no progress text.
async function waitForBackgroundWork(page: Page): Promise<void> {
  await expect(async () => {
    await page.reload();
    await expect(page.locator(".search-progress")).toHaveCount(0);
  }).toPass();
}

async function musicBrainzRequests(testServer: TestServer): Promise<number> {
  return (await testServer.sentHttpRequests()).filter(({ url }) => url.startsWith("https://musicbrainz.org/")).length;
}

function lineupName(page: Page, name: string) {
  return page.getByRole("article", { name, exact: true });
}

function matchRow(page: Page, name: string) {
  return page.getByRole("region", { name: /^Artist matches/ }).getByRole("listitem").filter({ hasText: name });
}

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return results.violations;
}

test.describe("admin", () => {
  test.beforeEach(async ({ logIn, musicBrainz, spotify }) => {
    await logIn(testAdmin);
    await musicBrainz.willGiveRecordedResponses();
    await spotify.willGiveRecordedArtists();
  });

  test("the admin changes the expected genres from Manage festivals", async ({ page, clashfinder }) => {
    await addDownload(page, clashfinder);
    const festival = page.getByRole("article", { name: "Download 2027" });

    await festival.getByRole("link", { name: "Change the expected genres of Download 2027" }).click();

    await expect(page).toHaveTitle("Change the expected genres of Download 2027 – Festival Playlist Maker");
    await expect(page.getByLabel("Expected genres", { exact: true })).toHaveValue("metal, hard rock");
    expect(await axeViolations(page)).toEqual([]);
    await page.getByLabel("Expected genres", { exact: true }).fill("metal, hard rock, punk rock");
    await page.getByRole("button", { name: "Change the expected genres" }).click();

    await expect(page).toHaveURL(/\/admin\/festivals\?genres=1$/);
    await expect(page.getByRole("heading", { name: "Changed the expected genres of Download 2027" })).toBeVisible();
    await expect(page.getByText("New expected genres: metal, hard rock, punk rock. None of the matches has a genre warning.")).toBeVisible();
    await expect(festival).toContainText("metal, hard rock, punk rock");
  });

  test("after a change, the genre warnings and the proposals use the new genres, with no new MusicBrainz request", async ({
    page,
    clashfinder,
    testServer,
  }) => {
    await addDownload(page, clashfinder);
    await page.goto("/admin/festivals/1/artist-matches");
    await waitForSearches(page);
    await page.getByRole("button", { name: "Save the match for The Prodigy" }).click();
    await expect(matchRow(page, "The Prodigy")).toContainText("Warning: none of the expected genres");
    await waitForBackgroundWork(page);
    const turnstile = lineupName(page, "Turnstile").getByRole("radio", { name: "Turnstile Proposed" });
    await expect(turnstile).toHaveAccessibleDescription(/Warning: none of the expected genres/);
    const requests = await musicBrainzRequests(testServer);

    await page.getByRole("link", { name: "Change the expected genres" }).click();
    await expect(page.getByRole("link", { name: "Artist matches for Download 2027" })).toBeVisible();
    await page.getByLabel("Expected genres", { exact: true }).fill("metal, hard rock, punk");
    await page.getByRole("button", { name: "Change the expected genres" }).click();

    // The browser goes back to Admin: artist matches.
    await expect(page).toHaveURL(/\/admin\/festivals\/1\/artist-matches\?genres$/);
    await expect(page.getByRole("heading", { name: "Changed the expected genres of Download 2027" })).toBeVisible();
    await expect(page.getByText("New expected genres: metal, hard rock, punk. 1 match has a genre warning.")).toBeVisible();
    await expect(page.getByText("Expected genres metal, hard rock, punk Change the expected genres")).toBeVisible();
    // The US Turnstile has "hardcore punk", which agrees with "punk".
    await expect(turnstile).not.toHaveAccessibleDescription(/Warning/);
    await expect(turnstile).toBeChecked();
    await expect(matchRow(page, "The Prodigy")).toContainText("Warning: none of the expected genres");

    await page.getByRole("link", { name: "Change the expected genres" }).click();
    await page.getByLabel("Expected genres", { exact: true }).fill("metal, hard rock, punk, electronic");
    await page.getByRole("button", { name: "Change the expected genres" }).click();

    await expect(page.getByText("New expected genres: metal, hard rock, punk, electronic. None of the matches has a genre warning.")).toBeVisible();
    await expect(matchRow(page, "The Prodigy")).not.toContainText("Warning");
    expect(await musicBrainzRequests(testServer)).toBe(requests);
  });

  test("incorrect input shows the problem with how to correct it, and keeps the entered text", async ({ page, clashfinder }) => {
    await addDownload(page, clashfinder);
    await page.goto("/admin/festivals/1/expected-genres?from=festivals");
    const field = page.getByLabel("Expected genres", { exact: true });
    const tooLong = `metal, ${"x".repeat(51)}`;

    for (const [text, problem] of [
      [" , ", "Enter one or more expected genres."],
      [tooLong, "Enter each genre with 50 characters or fewer."],
      [Array.from({ length: 21 }, (_, index) => `genre ${index}`).join(", "), "Enter a maximum of 20 expected genres."],
    ] as const) {
      await field.fill(text);
      await page.getByRole("button", { name: "Change the expected genres" }).click();

      await expect(page).toHaveTitle("Error: Change the expected genres of Download 2027 – Festival Playlist Maker");
      await expect(page.getByRole("region", { name: "Correct the problem to change the expected genres" })).toBeFocused();
      await expect(field).toHaveValue(text);
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(field).toHaveAccessibleDescription(new RegExp(`${problem}$`));
    }
    expect(await axeViolations(page)).toEqual([]);

    await page.getByRole("link", { name: "Enter a maximum of 20 expected genres." }).click();
    await expect(field).toBeFocused();
    await page.goto("/admin/festivals");
    await expect(page.getByRole("article", { name: "Download 2027" })).toContainText("metal, hard rock");
  });

  test("the admin changes the expected genres with the keyboard only", async ({ page, clashfinder }) => {
    await addDownload(page, clashfinder);
    await page.goto("/admin/festivals/1/expected-genres?from=festivals");

    const field = page.getByLabel("Expected genres", { exact: true });
    for (let presses = 0; presses < 20 && !(await field.evaluate((element) => element === document.activeElement)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(field).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(", punk rock");
    await page.keyboard.press("Enter");

    await expect(page.getByRole("heading", { name: "Changed the expected genres of Download 2027" })).toBeVisible();
  });

  test("an unknown festival shows Page not found", async ({ page }) => {
    const response = await page.goto("/admin/festivals/99/expected-genres");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  });
});

test("a user who is not the admin gets status 403 for the form and for its POST", async ({ page, logIn }) => {
  await logIn(testUser);

  const response = await page.goto("/admin/festivals/1/expected-genres");
  const post = await page.request.post("/admin/festivals/1/expected-genres", {
    form: { expectedGenres: "pop", from: "festivals" },
    headers: { origin: new URL(page.url()).origin },
  });

  expect(response?.status()).toBe(403);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Only the admin can open this page");
  expect(post.status()).toBe(403);
});
