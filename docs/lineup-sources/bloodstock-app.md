# Bloodstock app API

This document describes how the Bloodstock app gets the lineup. The application can use this API as the lineup source for Bloodstock (ADR-0004, ADR-0009). The API is not documented. The information comes from the Android app, version 0.0.34 (`ltd.meliora.bloodstock`), and from requests on 30 November 2026.

## Source of the information

Meliora Software Ltd makes the app with Expo (React Native). Its code is Hermes bytecode (version 96) in `assets/index.android.bundle`. The project did not decompile the bytecode. The information comes from the Expo configuration, from the string table of the bundle and from the responses:

| Item | Source in the app |
|---|---|
| Base address | `extra.BASE_URL` in `assets/app.config` |
| Lineup path | String `/getLineup` in the bundle |
| Fields | Strings `startTime`, `endTime`, `stageId`, `days` and `LINEUP_ARTIST_TIMES` in the bundle, and the response |

The string table does not show which function uses which string. The headers and the parameters of the request in the app are therefore not known. A request with no headers and no parameters gives the lineup.

## Request

The app gets the lineup in one request:

`GET https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup`

The address is an Amazon API Gateway address. The other paths in the bundle for this address are `/getMisc`, `/getNews` and `/polls`.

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

On 30 November 2026, the lineup entries had 3 stages: "Main" (7 entries), "Second" (5 entries) and "Signing Session" (5 entries). A Signing Session entry is a signing session of a band, not a performance. "Meet & Greet Q&A" on the stage "Second" is not a band. The lineup source must not use these entries as artists.

### Days

The API has no day object. The `date` field of each lineup entry is the day at midnight, for example `2026-12-05T00:00:00.000+00:00`. Use `date` for the day, not the date of `startTime`. Then a set that starts after midnight stays on the day of the festival. This is not confirmed, because the festival in the response has one day only.

### Set times

`startTime` and `endTime` are full times with an offset, for example `2026-12-05T17:50:00.000+00:00`. `duration` is the duration in minutes, as a string. The festival is in the United Kingdom in December, so UTC and the local time are the same. The `announcementDate` fields have the offset `+01:00`. The times in August will therefore probably have the correct offset. Make sure of this with the Bloodstock Open Air lineup.

The bundle has the setting `LINEUP_ARTIST_TIMES`. The app can therefore hide the set times. On 30 November 2026, each lineup entry had set times.

## Days, stages and set times

On 30 November 2026, the response contains Winter Gathering 2026 (5 December 2026), with days, stages and set times. It does not contain Bloodstock Open Air. The response contains only one festival, and the request has no parameter to select a festival. When the app changes to Bloodstock Open Air 2027 is not known.

Each band has an `announcementDate` and an `availabilityDate`. They are probably the dates when the app shows the band. Record the response again when the Bloodstock Open Air 2027 lineup appears.

## Change detection

These changes show that the API changed:

- The request gives a status other than 200.
- The response does not have the structure or the fields in this document. The lineup source tests use the recorded response in `test/fixtures/bloodstock-app/`. Record the response again with `record.sh` and run the tests.
- A new app version has a different `BASE_URL` in `assets/app.config`. The path `/getLineup` is not versioned.

The response has no `ETag`. To find a lineup change, compare `editionId` and `exportNumber` with the values of the last response. A different `editionId` shows a different festival. A different `exportNumber` shows a new export. The lineup in it can be the same.
