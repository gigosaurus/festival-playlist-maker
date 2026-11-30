# Audit record: Slam Dunk 2027 lineup from the Slam Dunk app

| Item | Value |
|---|---|
| Date | 30 November 2026 |
| Change | The Slam Dunk app lineup source uses the `eventId` of app version 6.0.3 (`fHcz46JT3qDEtFfEQnxecJ`), which gives Slam Dunk 2027. When the stages have no lineup entries, the lineup source gives the artists on the artist tabs of the app, without days, stages and set times. The interface did not change. Only the cause for an empty response has new text. |
| Pages in scope | Manage festivals: the notice and the festival after a change to the Slam Dunk app for Slam Dunk 2027. Change the lineup source for Slam Dunk 2027. Admin: artist matches for Slam Dunk 2027. |
| Auditor | Claude (AI assistant), for the change author |
| Release | No |
| Previous record | [2026-11-29-slam-dunk-app-lineup-source.md](2026-11-29-slam-dunk-app-lineup-source.md) |

Copy this record for the next audit. Change only the results that the new change affects, and update the evidence.

## Evidence sources

- **Test run:** the typecheck and 225 module tests passed. The full page test run gave 890 passed tests and 2 failed tests. The 2 failed tests were the new Slam Dunk 2027 test, at two sizes. Its expected time was incorrect. After the fix, the test passed at the two sizes.
- **Page tests:** `test/e2e/lineup-check.spec.ts` has 1 new test at two sizes: Slam Dunk 2027 changes to the Slam Dunk app and gets 48 lineup names, 48 new names and 2 removed names, with an axe WCAG 2.2 AA scan.
- **Module tests:** `test/modules/slam-dunk-app.test.ts` has 4 new tests with the new recorded response `event-2027.json`: 48 artists without day, stage or set times; no artists from `performances` when the stages have lineup entries; the tag comparison of the app; a clear cause for a different list of performances. The test of an empty response now also uses a tag that no artist has.
- **Screenshots:** Change the lineup source, Manage festivals after the change, and Admin: artist matches for Slam Dunk 2027. At 1280 px and on Pixel 7. No horizontal scrolling. The names in capital letters do not overflow.
- **Design decisions:** No page, type style, colour role, component role or animation changed, so [docs/design-spec.md](../design-spec.md) did not change. The lineup source is described in [docs/lineup-sources/slam-dunk-app.md](../lineup-sources/slam-dunk-app.md).

## Website acceptance criteria

The results of the previous record stay correct, except for the rows below.

| ID | Result | Evidence |
|---|---|---|
| FN-02 | Pass | The notice after the change reads the result from the database. A page test gives the 2027 response: the notice gives 48 lineup names, 48 new names and 2 removed names. |
| PB-06 | Pass, with outstanding items | Release test record below. |

## Editorial and design requirements

| ID | Result | Evidence |
|---|---|---|
| ED-04 | Pass | The cause for an empty response gives the possible reason ("The festival possibly did not announce artists yet.") and what to do when the app shows artists. |

## Release test record (PB-06)

| Check | Result |
|---|---|
| Open Change the lineup source for Slam Dunk 2027. Select "Change the lineup source to the Slam Dunk app". Manage festivals shows the notice with the lineup check result, and the lineup source "Slam Dunk app". | Pass |
| The festival shows the new names in capital letters, the 2 removed names, and "48 lineup names have no artist match". | Pass |
| Open Admin: artist matches. The 48 names wait for the MusicBrainz search. | Pass |
| Look at each state at 1280 px and on Pixel 7. Nothing overlaps or is cut off. | Pass |

The auditor did the page checks with a browser that Playwright controlled, and examined the screenshots. The Slam Dunk app API was a fake with the recorded 2027 response. The MusicBrainz API was a fake with no response, so the search stopped with a cause.

## Perception check (section 5, step 4)

Not done. A person who did not make the change must do it before the first release.

## Outstanding items

- The tests did not use the real API. On 30 November 2026 at 21:33 UTC, the auditor sent the request once to the real API. The recorded 2027 response is that response. Before the first release, get the lineup once from the real API through the application.
- The 2027 lineup has no days, stages or set times. Record the response again when the 2027 timetable appears.
- Each festival year needs the `eventId` of the latest app version. The lineup source document tells how to find it.
- The outstanding items from the previous record, except the item about the 2027 lineup.
