# Recorded Slam Dunk app responses

These are responses from the API of the Slam Dunk app. [docs/lineup-sources/slam-dunk-app.md](../../../docs/lineup-sources/slam-dunk-app.md) describes the API. When the API changes, record new responses with `record.sh`. Then the tests show which part of the application must change.

| File | Request | Recorded |
|---|---|---|
| `event-2026.json` | `GET https://services2.festyvent.com/festyvent/ws/event/53uPaVy9qHGSBqlGv2hjTs` | 29 November 2026 |
| `event-2027.json` | `GET https://services2.festyvent.com/festyvent/ws/event/fHcz46JT3qDEtFfEQnxecJ` | 30 November 2026 |

The files contain the recorded values with no change. They have no personal data and no secrets. The only email addresses in them are the contact addresses of the organisers and of Festyvent. The `accessToken` field of the 2027 file is empty.

`event-2026.json` contains the 2026 festival (23 and 24 May 2026), with the published timetable. It has 6 stages and 102 lineup entries, with set times. Each day has the same 51 entries, because Saturday is Slam Dunk South and Sunday is Slam Dunk North. The response had `ETag` `"0ce0c1b6a5a1baa3b1c21b01934dc7ed"`.

`event-2027.json` contains the 2027 festival (29 and 30 May 2027), before the timetable. Its one stage has no lineup entries. The artist tab (tag `artist`) has 48 artists. The response had `ETag` `"8a5bd4e685b0d3c6a2331e2a16ca8e2f"`. Record the response again when the 2027 timetable appears.
