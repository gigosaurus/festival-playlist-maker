# Audit record: The place of a MusicBrainz festival

| Item | Value |
|---|---|
| Date | 1 December 2026 |
| Change | #38. A MusicBrainz festival event makes a show a festival set only when the show is at the festival. The date of the show must be a day of the event, and the city of the venue must be 50 km or less from the place of the event. When the event or the show has no coordinates, only an event of 1 day is sufficient. The MusicBrainz event request now includes the places of the events (`inc=place-rels`). A database migration removes the stored festival sets, so that the next calculation checks them again. No page changes. |
| Pages in scope | None. The predicted songs of some artists can change, but the pages show them in the same way. |
| Auditor | Claude (AI assistant), for the change author |
| Release | No |
| Previous record | [2026-12-01-bloodstock-app-lineup-source.md](2026-12-01-bloodstock-app-lineup-source.md) |

Copy this record for the next audit. Change only the results that the new change affects, and update the evidence.

## Evidence sources

- **Recordings:** the MusicBrainz events of Bring Me the Horizon and Rage Against the Machine were recorded again on 1 December 2026, with the places. The numbers of events did not change (90 and 20).
- **Module tests:** `test/modules/predicted-songs.test.ts` has 3 new tests. Rage Against the Machine played 5 shows in the days of "RBC Bluesfest 2022, RBC Stage" (7 to 17 July 2022, Ottawa). Only the show in Ottawa on 15 July is a festival set from MusicBrainz, and it gets no setlist.fm search. The shows in East Troy, Chicago and Québec get a setlist.fm search, and they are not festival sets. A second test covers the rule without coordinates and a festival site outside the city (Bramham Park, approximately 14 km from Leeds). A third test covers the places from MusicBrainz: a place with coordinates, a place without coordinates, and an event with places in different locations. The setlist.fm show test checks the city coordinates. `test/modules/database.test.ts` has a test for the migration. The festival sets of Bring Me the Horizon and the predicted songs of both artists did not change.
- **Test run:** see the release test record below.
- **Design decisions:** [docs/design-spec.md](../design-spec.md), [ADR-0002](../adr/0002-setlist-fm-for-song-selection.md) and [GLOSSARY.md](../../GLOSSARY.md).

## Website acceptance criteria

The results of the previous record stay correct. The change has no page, text or style changes.

## Release test record (PB-06)

| Check | Result |
|---|---|
| The typecheck, 248 module tests and 980 page tests and standards checks pass. | Pass |
| Match a lineup name to Rage Against the Machine on Admin: artist matches, and open its predicted songs. The page shows 10 songs from setlists of the last 60 months and the long look-back warning, the same as before the change. At 1280 px and on Pixel 7, nothing overlaps or is cut off. | Pass |

The auditor did the page checks with a browser that Playwright controlled, and examined the screenshots. The tests replace the Spotify player with a fake page.

## Outstanding items

- The application does not calculate the existing predicted songs again. A stored result keeps its old songs until it stops being valid or the admin calculates it again.
- Many MusicBrainz places of festival stages have no coordinates, for example "Mainstage 1" at Hellfest. For an event of several days at such a place, only the setlist.fm count can find the festival set.
- The outstanding items from the previous record.
