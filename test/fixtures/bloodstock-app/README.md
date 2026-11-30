# Recorded Bloodstock app responses

This is a response from the API of the Bloodstock app. [docs/lineup-sources/bloodstock-app.md](../../../docs/lineup-sources/bloodstock-app.md) describes the API. When the API changes, record a new response with `record.sh`. Then the tests show which part of the application must change.

| File | Request | Recorded |
|---|---|---|
| `getLineup.json` | `GET https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup` | 30 November 2026 |

The file contains the recorded values with no change. It has no personal data and no secrets. It contains no email addresses. The band descriptions and the Spotify addresses are public information about the bands.

The response contains Winter Gathering 2026 (5 December 2026), not Bloodstock Open Air. It has 3 stages and 17 lineup entries, with set times. Five entries are on the stage "Signing Session", and one entry is "Meet & Greet Q&A". The response had `exportNumber` `1795795528440`. Record the response again when the app has the Bloodstock Open Air 2027 lineup.
