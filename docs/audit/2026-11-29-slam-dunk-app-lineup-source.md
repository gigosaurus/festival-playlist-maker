# Audit record: Slam Dunk app lineup source

| Item | Value |
|---|---|
| Date | 29 November 2026 |
| Change | #22. The API of the Slam Dunk app is a lineup source. On Change the lineup source, a festival with the name "Slam Dunk" has "Change the lineup source to the Slam Dunk app". The lineup source gives each artist on the stages, with the day, the stage and the set times. A response for a different year, or a failure, records the cause and keeps the stored lineup. The lineup check sends the `ETag` of the stored lineup, and status 304 keeps the lineup. Clashfinder stays the fallback. ADR-0008 now permits the daily lineup check. |
| Pages in scope | Change the lineup source (`/admin/festivals/{id}/lineup-source`): Slam Dunk before the change, Slam Dunk with the Slam Dunk app as the source, a festival that is not Download or Slam Dunk. Manage festivals: the lineup source fact, the notices and the cause of a different year. The pages from the previous record. |
| Auditor | Claude (AI assistant), for the change author |
| Release | No |
| Previous record | [2026-11-29-download-app-lineup-source.md](2026-11-29-download-app-lineup-source.md) |

Copy this record for the next audit. Change only the results that the new change affects, and update the evidence.

## Evidence sources

- **Standards test:** `test/e2e/standards.spec.ts` has the new state "Change the lineup source, the Slam Dunk app is the lineup source", at desktop (1280 × 720) and mobile (Pixel 7) sizes.
- **Test run:** the typecheck, 221 module tests and 890 page tests and standards checks ran on the change and on the fixes from the code review, and all passed.
- **Page tests:** `test/e2e/lineup-check.spec.ts` has 2 new tests at two sizes: the admin chooses the Slam Dunk app, gets the lineup again from it (status 304) and changes back to Clashfinder, with an axe WCAG 2.2 AA scan; a festival of 2027 gets the cause of a different year, keeps its lineup and has no axe violations. The test for a festival without a festival app now also checks that the server refuses the Slam Dunk app choice (status 400).
- **Module tests:** `test/modules/slam-dunk-app.test.ts` has 16 tests with the recorded response in `test/fixtures/slam-dunk-app/`: 50 artists and 100 entries on 6 stages, without "CLOSING PARTY" and the areas that are not stages; the local set times; the request and headers of the app; `If-None-Match` and status 304; a different year; hidden set times; a set with length 0 and a performance with `artists` null; a clear cause for each failure (unknown identifier, server error, connection failure, invalid JSON, a different structure, an unknown time format, no stages); the refused address; the stored `ETag` and its removal at a change of source; a failure that keeps the stored lineup.
- **Screenshots:** Change the lineup source before and after the change, and Manage festivals after a change that got the lineup and after a change with a different year. At 1280 px and on Pixel 7. No horizontal scrolling.
- **Design decisions:** [docs/design-spec.md](../design-spec.md). The lineup source is described in [docs/lineup-sources/slam-dunk-app.md](../lineup-sources/slam-dunk-app.md).

## Website acceptance criteria

The results of the previous record stay correct, except for the rows below.

| ID | Result | Evidence |
|---|---|---|
| IA-02 | Pass | Page-to-task map: Change the lineup source now also supports the choice of the Slam Dunk app (#22). |
| CT-04 | Pass | "Change the lineup source to the Slam Dunk app" and "Get the lineup from the Slam Dunk app again" name the source. Page tests check the result of each. |
| FN-02 | Pass | The notice after the change reads the result from the database. A page test gives a response of a different year: the notice says that the application did not get the lineup, and the festival keeps 2 names. |
| FN-04 | Pass | Error: the cause shows with the festival. The Slam Dunk app needs no setting, so it has no unavailable state. Permission-restricted: the previous test for a user who is not the admin still passes. |
| PB-01 | Pass | The Download app and the Slam Dunk app use the same section function, with the same headings and buttons. |
| PB-06 | Pass, with outstanding items | Release test record below. |

## Additional content requirements

| ID | Result | Evidence |
|---|---|---|
| CP-07 | Pass | The page does not warn before the action that the app can have the previous year. The cause after the action tells the admin what happened. |

## Editorial and design requirements

| ID | Result | Evidence |
|---|---|---|
| ED-01 | Pass | The page brief of Change the lineup source in the design spec. |
| ED-04 | Pass | The cause of a different year gives the consequence: the dates in the app and "The app does not have the 2027 lineup yet." |

## Release test record (PB-06)

| Check | Result |
|---|---|
| Open Change the lineup source for Slam Dunk 2027. The Slam Dunk app section is above the Clashfinder search. There is no Download app section. | Pass |
| Select "Change the lineup source to the Slam Dunk app" for Slam Dunk 2027. The cause "The Slam Dunk app has the festival of 23 – 24 May 2026, not the 2027 festival." shows with the festival, and it keeps its lineup. | Pass |
| Do the same for Slam Dunk 2026. Manage festivals shows "Got 50 lineup names from the Slam Dunk app." and the lineup source "Slam Dunk app". | Pass |
| Open the page again. Select "Get the lineup from the Slam Dunk app again". The request has `If-None-Match`, the app gives status 304, and the notice is "Got the lineup of Slam Dunk 2026", without the numbers of the earlier lineup change. The lineup time is the time of the check. | Pass |
| Search Clashfinder and choose a page. The source is Clashfinder again. | Pass |
| Look at each state at 1280 px and on Pixel 7. Nothing overlaps or is cut off. | Pass |

The auditor did the page checks with a browser that Playwright controlled, and examined the screenshots. The Slam Dunk app API was a fake with the recorded response.

## Perception check (section 5, step 4)

Not done. A person who did not make the change must do it before the first release.

## Outstanding items

- The tests did not use the real API. On 29 November 2026 at 17:32 UTC, the auditor sent the request once to the real API. The response was the same as the recorded response, with the same `ETag`. Before the first release, get the lineup once from the real API through the application.
- On 29 November 2026, the app has the 2026 festival only. Slam Dunk 2027 cannot use the Slam Dunk app until the app has the 2027 lineup. Record the response again then.
- The app gives the names in capital letters. After a change from Clashfinder, the names with a different case show as new names and removed names. The artist matches stay, but the interest levels of the users belong to the lineup name, so they do not move to the new name.
- The outstanding items from the previous record.
