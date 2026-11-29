# Audit record: Download app lineup source

| Item | Value |
|---|---|
| Date | 29 November 2026 |
| Change | #20. The API of the Download app is a lineup source. On Change the lineup source, a festival with the name "Download" has "Change the lineup source to the Download app". The lineup source gives each published artist, with the day, the stage and the set times when the API gives them. A failure records the cause and keeps the stored lineup. Clashfinder stays the fallback. Manage festivals shows "Download app" as the lineup source, and the notices name the source. |
| Pages in scope | Change the lineup source (`/admin/festivals/{id}/lineup-source`): Download before the change, Download with the Download app as the source, a festival that is not Download. Manage festivals: the lineup source fact and the notices. The pages from the previous record. |
| Auditor | Claude (AI assistant), for the change author |
| Release | No |
| Previous record | [2026-11-23-listen-before-choosing.md](2026-11-23-listen-before-choosing.md) |

Copy this record for the next audit. Change only the results that the new change affects, and update the evidence.

## Evidence sources

- **Standards test:** `test/e2e/standards.spec.ts` has the new state "Change the lineup source, the Download app is the lineup source", at desktop (1280 × 720) and mobile (Pixel 7) sizes. All checks passed.
- **Page tests:** 872 page tests and standards checks ran on the change, and all passed. `test/e2e/lineup-check.spec.ts` has 3 new tests at two sizes: the admin chooses the Download app, gets the lineup again from it and changes back to Clashfinder, with axe WCAG 2.2 AA scans; a Download app failure shows the cause and keeps the lineup; a festival that is not Download has no Download app choice, and the server refuses the choice (status 400).
- **Module tests:** 205 tests pass. `test/modules/download-app.test.ts` has 12 tests with the recorded responses in `test/fixtures/download-app/`: 101 published artists without the deleted artists, the requests and headers of the app with the pause, the days, stages and local set times, and a clear cause for each failure (refused key, unknown edition, server error, connection failure, invalid JSON, a different structure, an unknown time format, a next page on a different address, no published artists, no key).
- **Screenshots:** Change the lineup source before and after the change, and Manage festivals after the change. At 1280 px and on Pixel 7. No horizontal scrolling.
- **Design decisions:** [docs/design-spec.md](../design-spec.md). The lineup source is described in [docs/lineup-sources/download-app.md](../lineup-sources/download-app.md).

## Website acceptance criteria

The results of the previous record stay correct, except for the rows below.

| ID | Result | Evidence |
|---|---|---|
| IA-02 | Pass | Page-to-task map: Change the lineup source now also supports the choice of the Download app (#20). |
| IA-03 | Pass | With the Download app as the source, the section heading is "Download app", because the fact "Lineup source now" already states the source. The first version repeated "Lineup source now: Download app". The screenshot review found it, and the heading changed. |
| IA-04 | Pass | The preferred source (ADR-0004) is first. The Clashfinder search, the fallback, is second. |
| CT-04 | Pass | "Change the lineup source to the Download app" and "Get the lineup from the Download app again" name the source, because the page has two change actions. Page tests check the result of each. |
| CT-05 | Pass | "Lineup source" and "Lineup check" agree with the glossary. |
| FN-02 | Pass | The notice after the change reads the result from the database. A page test makes the stages request fail: the notice says that the application did not get the lineup, and the festival keeps 3 names. |
| FN-04 | Pass | Error: the cause shows with the festival. Unavailable: without `DOWNLOAD_APP_KEY`, the section tells the admin to set it, and has no button. A module test checks that no request goes out. No page test shows this state, because the test server always has the key (outstanding item). Permission-restricted: the previous test for a user who is not the admin still passes. |
| PB-01 | Pass | Manage festivals and Change the lineup source use the same function for the lineup source text. |
| PB-06 | Pass, with outstanding items | Release test record below. |

## Additional content requirements

| ID | Result | Evidence |
|---|---|---|
| CP-07 | Pass | The page does not explain the API, the edition identifier or the set times. Version 1 does not show set times, and the notice gives the result. |

## Editorial and design requirements

| ID | Result | Evidence |
|---|---|---|
| ED-01 | Pass | The page brief of Change the lineup source in the design spec. |
| ED-03 | Pass | The content table in the design spec, with the removed content. |
| ED-04 | Pass | The admin is also the operator, so the unavailable state names the setting. The causes give the consequence and the action (for example "Check DOWNLOAD_APP_KEY in the .env file."). |

## Release test record (PB-06)

| Check | Result |
|---|---|
| Open Change the lineup source for Download 2027. The Download app section is above the Clashfinder search. Opening the page sends no request. | Pass |
| Select "Change the lineup source to the Download app". Manage festivals shows "Got 101 lineup names from the Download app." and the lineup source "Download app". The application sent 4 requests. | Pass |
| Open the page again. The section has "Get the lineup from the Download app again". Select it. The notice is "Got the lineup of Download 2027". | Pass |
| Search Clashfinder and choose a page. The source is Clashfinder again, with the link to the page. | Pass |
| Make the stages request fail. The cause shows with the festival, and the festival keeps its lineup. | Pass |
| Open the page for Bloodstock. It has no Download app section. | Pass |
| Look at each state at 1280 px and on Pixel 7. Nothing overlaps or is cut off. | Pass |

The auditor did the page checks with a browser that Playwright controlled, and examined the screenshots. The Download app API was a fake with the recorded responses.

## Perception check (section 5, step 4)

Not done. A person who did not make the change must do it before the first release.

## Outstanding items

- The real API was not used in this change. Before the first release, set `DOWNLOAD_APP_KEY` and get the lineup once.
- The recorded responses have no performance. The format of the set times is an assumption, and a different format stops the lineup with a clear cause. Record the responses again when the app shows the timetable.
- The edition identifier `downloadfestival2026` comes from app version 13.4.2. On 19 November 2026 it gave the artists of the next festival. A new app version can change it.
- The page state without `DOWNLOAD_APP_KEY` has no page test or screenshot.
- The outstanding items from the previous record.
