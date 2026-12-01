# Recorded Bloodstock app responses

These are responses from the API of the Bloodstock app. [docs/lineup-sources/bloodstock-app.md](../../../docs/lineup-sources/bloodstock-app.md) describes the API. When the API changes, record new responses with `record.sh`. Then the tests show which part of the application must change.

| File | Request | Recorded |
|---|---|---|
| `getLineup.json` | `GET https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup` | 30 November 2026 |
| `edition-2025.json` | `GET https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup?editionId=cm9ct3z2m02311dldazuftoj4` | 1 December 2026 |

The files contain the recorded values with no change. They have no personal data and no secrets. They contain no email addresses. The band descriptions and the Spotify addresses are public information about the bands.

`getLineup.json` is the response to the request of the app and of the application. It contains the current festival of the app: Winter Gathering 2026 (5 December 2026), not Bloodstock Open Air. It has 3 stages and 17 lineup entries, with set times. The response had `exportNumber` `1795795528440`.

`edition-2025.json` contains Bloodstock Open Air 2025 (7 to 10 August 2025). The application does not send this request, because it does not know the edition identifier of the next festival. The tests use the response because it is a real Bloodstock Open Air lineup. It has 200 lineup entries on 7 stages, with set times. 28 entries are on the stage "Signing Tent".

Record `getLineup.json` again when the app has the Bloodstock Open Air 2027 lineup.
