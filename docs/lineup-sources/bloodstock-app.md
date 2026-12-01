# Bloodstock app API

This document describes how the Bloodstock app gets the lineup. The application can use this API as the lineup source for Bloodstock (ADR-0004, ADR-0009). The API is not documented. The information comes from the Android app, version 0.0.34 (`ltd.meliora.bloodstock`), and from requests on 30 November and 1 December 2026.

## Source of the information

Meliora Software Ltd makes the app with Expo (React Native). Its code is Hermes bytecode (version 96) in `assets/index.android.bundle`. The project did not decompile the bytecode. The information comes from the Expo configuration, from the string table of the bundle and from the responses:

| Item | Source in the app |
|---|---|
| Base address | `extra.BASE_URL` in `assets/app.config` |
| Lineup path | String `/getLineup` in the bundle |
| Fields | Strings `startTime`, `endTime`, `stageId`, `days` and `LINEUP_ARTIST_TIMES` in the bundle, and the response |
| Edition parameter | Strings `?editionId=`, `setEditionId`, "Override Edition", "Clear Edition Id" and "No edition loaded" in the bundle |

The string table does not show which function uses which string. The headers of the request in the app are therefore not known. A request with no headers and no parameters gives the lineup.

The app can download new code from `updates.meliora.ltd` (Expo updates). The code in version 0.0.34 can therefore be different from the code that the app runs.

## Request

The app gets the lineup in one request:

`GET https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup`

The address is an Amazon API Gateway address. The other paths in the bundle for this address are `/getMisc`, `/getNews` and `/polls`.

Without a parameter, the response contains the current festival of the app. The parameter `editionId` selects a different festival. On 1 December 2026, `getLineup?editionId=cm9ct3z2m02311dldazuftoj4` gave Bloodstock Open Air 2025, with the same structure. The bundle has the parameter as text, but it is not known when the app sends it. The bundle probably uses it for the "Override Edition" setting.

The edition identifiers of earlier festivals are in the lineup entries of the bands (`bookings[].band.bookings[].editionId`). They are not in a list:

| Edition | `editionId` |
|---|---|
| Bloodstock Open Air 2022 | `cljpnevea0007asvfh0w3m2be` |
| Bloodstock Open Air 2023 | `cljzv4h7005241inyie6w363n` |
| Bloodstock Open Air 2024 | `cls1tw33e03301hpddl3h38b0` |
| Bloodstock Open Air 2025 | `cm9ct3z2m02311dldazuftoj4` |
| Winter Gathering 2025 | `cmig2mihc006410l1mjf9jz03` |
| Winter Gathering 2026 | `cmu3xwkiw002110i4j1119dy8` |

The identifier of Bloodstock Open Air 2027 is not known. The 2026 lineup entries of the bands have `editionId` `null`. `getMisc` gives the settings, the food vendors, the information pages, the sponsors and the notifications of the app, but no list of editions. On 1 December 2026, its setting `COUNTDOWN_TEXT` was "WINTER GATHERING 2026", and `TIMEZONE` was "Europe/London".

The app also uses these services. The lineup source must not send requests to them:

- A second API Gateway address, `https://di6z6fltn1.execute-api.eu-west-1.amazonaws.com/default`. Its function is not known.
- Supabase (`lbhhhahlytwqwqkerwlz.supabase.co`), for user accounts and the personal lineup of a user.
- `updates.meliora.ltd`, for app updates.
- Amazon S3 (`bloodstock-lineup.s3.eu-west-2.amazonaws.com`), for the band images.

## Authentication and headers

The request does not need a user account, an API key or a token. It needs no headers.

The server always compresses the response with gzip, also when the request has no `Accept-Encoding` header. The client must therefore decompress the response (for example `curl --compressed`). The response has `content-type: application/json` and `cache-control: no-store`. It has no `ETag` and no `Last-Modified` header. On 30 November 2026, the compressed response had 16,770 bytes, and the JSON had 90,016 bytes.

## Response

The response is one object:

| Field | Content |
|---|---|
| `bookings` | The lineup entries. Each entry has the band and the stage in it. |
| `bands` | The bands of the entries. A band with more than one entry occurs more than one time. |
| `clashfinder` | The same lineup, in stages: `name` is the festival name, and `locations[].events[]` are the entries. |
| `stages` | An empty list on 30 November 2026. |
| `editionId` | The identifier of the festival in the response. |
| `exportNumber` | A time in milliseconds, as a string. `1795795528440` is 27 November 2026, 16:05 UTC. It is probably the time of the export. |
| `date` | A time, `2026-11-28T11:00:00.000+00:00` on 30 November 2026. Its function is not known. |

These fields are important for the lineup:

| Object | Fields that the lineup source uses |
|---|---|
| Lineup entry (`bookings[]`) | `id`, `date`, `startTime`, `endTime`, `duration`, `stage`, `band` |
| Stage (`bookings[].stage`) | `id`, `name`, `order` |
| Band (`bookings[].band`) | `id`, `name` |
| Band (`bands[]`) | `id`, `name`, `socials.spotify` |

The band in a lineup entry has no `socials` field. To get the Spotify address of a band, find the band in `bands` with the same `id`. On 30 November 2026, 2 of the 12 bands had `socials.spotify`, for example `https://open.spotify.com/artist/1GrMK8gLT552zCWjIRwtcP`. The fields `genres`, `links` and `buttons` were `null`.

The bands and their identifiers stay the same from one festival to the next. `bands[].bookingIds` also contains the entries of earlier festivals.

### Stages

On 30 November 2026, the Winter Gathering entries had 3 stages: "Main" (7 entries), "Second" (5 entries) and "Signing Session" (5 entries). The Bloodstock Open Air 2025 entries had 7 stages: "New Blood" (42), "Serpent's Lair (VIP)" (40), "Sophie Lancaster" (39), "Signing Tent" (28), "Ronnie James Dio" (27), "EMP" (15) and "Battle Arena" (9).

An entry on "Signing Session" or "Signing Tent" is a signing session of a band, not a performance. The band also has a performance.

Some entries are events, not artists. Examples are "Meet & Greet Q&A", "Bloodstock Closing Party", "Silent Disco", "Pop -Up Puppet Cinema presents Jaws" and "The Battle of Bloodstock - Viking Combat". "Serpent's Lair (VIP)" also has tribute bands, for example "SlipKnowt". The events have the same fields as the bands, and no field shows the difference.

### Days

The API has no day object. The `date` field of each lineup entry is the day of `endTime`, at midnight. For example, "SlipKnowt" starts on 10 August 2025 at 23:00 and ends at 00:30, and its `date` is 11 August. Do not use `date` for the festival day.

### Set times

`startTime` and `endTime` are full times with the local offset, for example `2025-08-10T21:10:00.000+01:00` in August and `2026-12-05T17:50:00.000+00:00` in December. `duration` is the duration in minutes, as a string. In the 2025 response, each time had the offset `+01:00`.

The bundle has the setting `LINEUP_ARTIST_TIMES`. The app can therefore hide the set times. On 30 November 2026, each lineup entry had set times.

## Days, stages and set times

On 30 November 2026, the response contains Winter Gathering 2026 (5 December 2026), with days, stages and set times. It does not contain Bloodstock Open Air 2027. The app probably changes to Bloodstock Open Air 2027 after Winter Gathering. This is not confirmed.

Each band has an `announcementDate` and an `availabilityDate`. They are probably the dates when the app shows the band. Record the response again when the Bloodstock Open Air 2027 lineup appears.

## Change detection

These changes show that the API changed:

- The request gives a status other than 200.
- The response does not have the structure or the fields in this document. The lineup source tests use the recorded responses in `test/fixtures/bloodstock-app/`. Record the responses again with `record.sh` and run the tests.
- A new app version has a different `BASE_URL` in `assets/app.config`. The path `/getLineup` is not versioned.

The response has no `ETag`. To find a lineup change, compare `editionId` and `exportNumber` with the values of the last response. A different `editionId` shows a different festival. A different `exportNumber` shows a new export. The lineup in it can be the same.

## The lineup source in the application

`src/bloodstock-app.ts` is the lineup source (#24). The admin can choose it for a festival with the name "Bloodstock" or "Bloodstock Open Air". It sends the request without a parameter, as the app does. It uses the response in this way:

- Each entry in `bookings` gives one lineup entry: the band name, the stage name and the set times from `startTime` and `endTime`. The local times are in `Europe/London`. An entry without a stage or set times gives the name only.
- The day is the local date of `startTime`. A set that starts before 06:00 is on the day before, so that a set after midnight stays on its festival day.
- The entries on a stage with "Signing" in its name are not lineup entries. The events and the tribute bands are lineup entries. The admin marks them "no match", as on a Clashfinder page.
- `clashfinder.name` gives the festival in the response, for example "Bloodstock Open Air 2025". The name without the year must be "Bloodstock" or "Bloodstock Open Air". The year at the end of the name must be the year of the festival. Without a year in the name, the lineup source uses the year of the first day. A different festival or a different year fails with a cause that names the festival in the app. The stored lineup does not change.
- The lineup source does not use `editionId` or `exportNumber`. The identifier of the next festival is not known before the app shows it. Each lineup check gets the full response, and the application compares the lineup with the stored lineup.
- A response that does not agree with this document fails with a cause that ends with "The Bloodstock app API possibly changed." Then record the response again and run the tests.

The HTTP client refuses each other address on the API Gateway origin of the lineup, also `getLineup` with a parameter (ADR-0009).
