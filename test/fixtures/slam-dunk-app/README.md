# Recorded Slam Dunk app responses

This is a response from the API of the Slam Dunk app. [docs/lineup-sources/slam-dunk-app.md](../../../docs/lineup-sources/slam-dunk-app.md) describes the API. When the API changes, record a new response with `record.sh`. Then the tests show which part of the application must change.

| File | Request | Recorded |
|---|---|---|
| `event.json` | `GET https://services2.festyvent.com/festyvent/ws/event/53uPaVy9qHGSBqlGv2hjTs` | 29 November 2026 |

The file contains the recorded values with no change. It has no personal data and no secrets. The only email addresses in it are the contact addresses of the organisers.

The response contains the 2026 festival (23 and 24 May 2026). It has 6 stages and 102 lineup entries, with set times. Each day has the same 51 entries, because Saturday is Slam Dunk South and Sunday is Slam Dunk North. The response had `ETag` `"0ce0c1b6a5a1baa3b1c21b01934dc7ed"`. Record the response again when the 2027 lineup appears.
