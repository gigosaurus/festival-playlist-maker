# Audit record: Bloodstock app lineup source

| Item | Value |
|---|---|
| Date | 1 December 2026 |
| Change | #24. The API of the Bloodstock app is a lineup source. On Change the lineup source, a festival with the name "Bloodstock" or "Bloodstock Open Air" has "Change the lineup source to the Bloodstock app". The lineup source gives each lineup entry of the response, with the day, the stage and the set times. It does not give the signing sessions. A response with a different festival or a different year, or a failure, records the cause and keeps the stored lineup. Clashfinder stays the fallback. |
| Pages in scope | Change the lineup source (`/admin/festivals/{id}/lineup-source`): Bloodstock 2025 before the change, Bloodstock 2025 with the Bloodstock app as the source, a festival that is not Download, Slam Dunk or Bloodstock. Manage festivals: the lineup source fact, the notices and the cause of a different festival. The pages from the previous record. |
| Auditor | Claude (AI assistant), for the change author |
| Release | No |
| Previous record | [2026-11-30-slam-dunk-2027-lineup.md](2026-11-30-slam-dunk-2027-lineup.md) |

Copy this record for the next audit. Change only the results that the new change affects, and update the evidence.

## Evidence sources

- **Standards test:** `test/e2e/standards.spec.ts` has the new state "Change the lineup source, the Bloodstock app is the lineup source", at desktop (1280 × 720) and mobile (Pixel 7) sizes.
- **Test run:** the typecheck, 239 module tests and 910 page tests and standards checks ran on the change, and all passed.
- **Page tests:** `test/e2e/lineup-check.spec.ts` has 2 new tests at two sizes. In the first test, the admin chooses the Bloodstock app for Bloodstock 2025, gets the lineup again on the next day and changes back to Clashfinder, with an axe WCAG 2.2 AA scan. In the second test, Bloodstock 2027 gets the cause of a different festival (Winter Gathering 2026), keeps its lineup and has no axe violations. The test for a festival without a festival app now uses "Wacken Open Air", and it also checks that the server refuses the Bloodstock app choice (status 400).
- **Module tests:** `test/modules/bloodstock-app.test.ts` has 14 tests with the recorded responses in `test/fixtures/bloodstock-app/`: Bloodstock Open Air 2025 with 172 lineup entries and 154 names on 6 stages, without the 28 signing sessions; the local set times in summer and in winter; a set after midnight on its festival day; an entry without a stage or set times; the request without parameters and headers; a different festival and a different year; the year from the first day; no artists; a clear cause for each failure (server error, unknown address, connection failure, invalid JSON, a different structure, an unknown time format); the refused addresses, also `getLineup` with `editionId`; a failure that keeps the stored lineup.
- **Screenshots:** Change the lineup source before and after the change, and Manage festivals after a change that got the lineup and after a change with a different festival. At 1280 px and on Pixel 7.
- **Design decisions:** [docs/design-spec.md](../design-spec.md). The lineup source is described in [docs/lineup-sources/bloodstock-app.md](../lineup-sources/bloodstock-app.md).

## Website acceptance criteria

The results of the previous record stay correct, except for the rows below.

| ID | Result | Evidence |
|---|---|---|
| IA-02 | Pass | Page-to-task map: Change the lineup source now also supports the choice of the Bloodstock app (#24). |
| CT-04 | Pass | "Change the lineup source to the Bloodstock app" and "Get the lineup from the Bloodstock app again" name the source. Page tests check the result of each. |
| FN-02 | Pass | The notice after the change reads the result from the database. A page test gives a response with a different festival: the notice says that the application did not get the lineup, and the festival keeps 2 names. |
| FN-04 | Pass | Error: the cause shows with the festival. The Bloodstock app needs no setting, so it has no unavailable state. Permission-restricted: the previous test for a user who is not the admin still passes. |
| PB-01 | Pass | The three festival apps use the same section function, with the same headings and buttons. |
| PB-06 | Pass, with outstanding items | Release test record below. |

## Additional content requirements

| ID | Result | Evidence |
|---|---|---|
| CP-07 | Pass | The page does not warn before the action that the app can have a different festival. The cause after the action tells the admin what happened. |

## Editorial and design requirements

| ID | Result | Evidence |
|---|---|---|
| ED-01 | Pass | The page brief of Change the lineup source in the design spec. |
| ED-04 | Pass | The cause of a different festival gives the consequence: the festival and the dates in the app, and "The app does not have the lineup of Bloodstock 2027 yet." |

## Release test record (PB-06)

| Check | Result |
|---|---|
| Open Change the lineup source for Bloodstock 2025. The Bloodstock app section is above the Clashfinder search. There is no Download app or Slam Dunk app section. | Pass |
| Select "Change the lineup source to the Bloodstock app". Manage festivals shows "Got 154 lineup names from the Bloodstock app." and the lineup source "Bloodstock app". | Pass |
| Open the page again. The heading is "Bloodstock app", and the button is "Get the lineup from the Bloodstock app again". | Pass |
| Do the same for Bloodstock 2027. The cause "The Bloodstock app has Winter Gathering 2026 (5 December 2026), not Bloodstock 2027." shows with the festival, and it keeps its lineup. | Pass |
| Look at each state at 1280 px and on Pixel 7. Nothing overlaps or is cut off. | Pass |

The auditor did the page checks with a browser that Playwright controlled, and examined the screenshots. The Bloodstock app API was a fake with the recorded responses.

## Perception check (section 5, step 4)

Not done. A person who did not make the change must do it before the first release.

## Outstanding items

- The tests did not use the real API. Before the first release, get the lineup once from the real API through the application.
- On 1 December 2026, the current festival of the app is Winter Gathering 2026. Bloodstock Open Air 2027 cannot use the Bloodstock app until the app changes to it, probably after 5 December 2026. Record `getLineup.json` again then, and make sure of the festival name.
- The lineup source removes only the signing sessions. The 2025 lineup also has events and tribute bands, for example "Bloodstock Closing Party" and "SlipKnowt". The admin must mark them "no match".
- The outstanding items from the previous record.
