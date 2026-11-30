# Slam Dunk app API

This document describes how the Slam Dunk app gets the lineup. The application can use this API as the lineup source for Slam Dunk (ADR-0004, ADR-0008). The API is not documented. The information comes from the Android app, version 5.1.2 (`com.clarifimedia.festyvent.slamdunk`), and from one request on 29 November 2026.

## Source of the information

The app is a React Native app on the Festyvent platform of Clarifi Media. Its code is Hermes bytecode in `assets/index.android.bundle`. The information comes from the decompiled bundle (`hermes-dec`) and from the resources of the app:

| Item | Source in the app |
|---|---|
| Base address | `eventBaseUrl` in the configuration module of the bundle |
| Festival identifier | String resource `eventId` |
| Request and headers | Function `fetchEvent` |
| Stages and days | Functions `filterAreasByDay` and `getDays` |
| Artists and Spotify addresses | Functions `getMainArtists`, `getLineupsForArtist` and `getSpotifyUrl` |

## Request

The app gets all the data of the festival in one request:

`GET https://services2.festyvent.com/festyvent/ws/event/53uPaVy9qHGSBqlGv2hjTs`

The last part of the address is the `eventId` string resource. Other festivals on the Festyvent platform use the same address with a different identifier. An app update can change the identifier.

The response is a static JSON file. Amazon S3 keeps the file, and CloudFront sends it. On 29 November 2026, the file had 732,406 bytes.

The app uses other services for user accounts, schedules, push notifications, analytics and merchandise. These services are `members-api.festyvent.com`, three `execute-api.eu-west-1.amazonaws.com` addresses and Shopify. The lineup source must not send requests to them.

## Authentication and headers

The request does not need a user account, an API key or a token. The app sends these headers:

| Header | Value |
|---|---|
| `Cache-Control` | `max-age=0` |
| `If-None-Match` | The `ETag` of the last response. The app sends this header only when it has an earlier response. |

When the file did not change, the status is 304 and the response has no body. Otherwise the status is 200, and the response has a new `ETag`.

## Response

The response is one `event` object. These fields are important for the lineup:

| Object | Fields that the lineup source uses |
|---|---|
| `event` | `idString`, `name`, `officialStart`, `officialEnd`, `tz`, `_updatedAt`, `areas`, `zones` |
| Area | `idString`, `name`, `order`, `description`, `lineup` |
| Lineup entry | `idString`, `startTime`, `startString`, `length`, `stageId`, `performance` |
| Performance | `idString`, `name`, `artists` |
| Artist (`performance.artists[].artist`) | `idString`, `name`, `priority`, `artistTag`, `urls` |

### Stages

An area is a stage, a page of information or a list of food vendors. The `description` field of an area is a JSON string. A stage has `"showInVip": "LINE UP"` in it. Use only these areas. On 29 November 2026, 6 of the 57 areas were stages.

### Days

The API has no day object. The app makes the days from `officialStart` and `officialEnd`. It puts each lineup entry on the date of its `startTime` in the `tz` time zone (`Europe/London`).

Slam Dunk has two sites. Saturday is Slam Dunk South in Hatfield, and Sunday is Slam Dunk North in Leeds. The `zones` field gives the two site names. The two days have the same stages and the same performances.

### Set times

`startTime` is in UTC. `startString` is the same time in local time, for example `2026/05/23 12:35`. `length` is the duration in minutes. `endTime` is not in the lineup entries, so the end time is `startTime` plus `length`.

### Artists

The lineup has the performances in the `lineup` of each stage. Some performances do not have an artist, for example "CLOSING PARTY". The `performances` field of `event` also contains performances that no stage lists. On 29 November 2026, three artists with `artistTag` `sd26` were only in `performances`. Do not use `performances` for the lineup.

An artist can have a Spotify address in `urls`. The entry has `"name": "Spotify"` and a `link` such as `https://open.spotify.com/artist/<ID>?si=...`. On 29 November 2026, 34 of the 51 performances on the stages had a Spotify address.

## Days, stages and set times

On 29 November 2026, the response contains the 2026 festival (23 and 24 May 2026), with days, stages and set times. The app name is "Slam Dunk 2027", but the 2027 lineup is not in the response yet. The file changed last on 30 September 2026.

The stages and the lineup entries appear when the festival publishes the timetable. Before that, the app shows "Set times coming soon." The area field `hideTimesForPerformances` can hide the times of a stage. On 29 November 2026, its value was `no` on each stage. Record the response again when the 2027 lineup appears.

## Change detection

These changes show that the API changed:

- The request gives a status other than 200 or 304. A new identifier in a new app version can cause this.
- The response does not have the structure or the fields in this document. The lineup source tests use the recorded response in `test/fixtures/slam-dunk-app/`. Record the response again with `record.sh` and run the tests.
- No area has `"showInVip": "LINE UP"`, but the app shows a lineup.
- A new app version has a different `eventBaseUrl`. The `ws/event` part of the address is not versioned.

To find a lineup change, send the request with the `ETag` of the last response in `If-None-Match`. A status 304 shows that the lineup did not change.

## The lineup source in the application

`src/slam-dunk-app.ts` is the lineup source (#22). The admin can choose it on Change the lineup source for a festival with the name "Slam Dunk" (or "Slam Dunk Festival"). It needs no setting in the `.env` file. The HTTP client (`src/http-client.ts`) refuses each request to a different address on `services2.festyvent.com`.

The lineup source sends the request with `Cache-Control: max-age=0`. The festival stores the `ETag` of the response as the version of its lineup. The next lineup check sends the version in `If-None-Match`. Status 304 keeps the stored lineup and records no lineup change. The result is the same as a check that gets an identical lineup: the time of the lineup on Manage festivals becomes the time of the check, and the artist searches for the names without a search start again. A set with a length of 0 or less has no end time. A performance with `artists` null or an empty list has no artist, the same as "CLOSING PARTY". A change of the lineup source removes the version.

The lineup source gives one entry for each artist of each lineup entry on a stage. A performance without an artist gives no entry. The day is the local date of `startTime` in the `tz` time zone. The stage is the area name. The start time is the local `startTime`, and the end time is the start time plus `length`. A stage with `hideTimesForPerformances` "yes" gives the day and the stage, but no set times.

The response contains one festival. When the local date of `officialStart` is not in the year of the stored festival, the lineup source fails with the cause "The Slam Dunk app has the festival of {dates}, not the {year} festival." Then the festival keeps its stored lineup. This prevents the 2026 lineup in Slam Dunk 2027, before the app has the 2027 lineup.

The app gives the artist names in capital letters, for example "GOOD CHARLOTTE". The lineup source does not change them. An artist match belongs to the name text in lowercase, so the matches from a Clashfinder lineup stay. But a name with a different case is a different lineup name. After a change from Clashfinder, the lineup check therefore shows the names as new names and removed names.

Each failure gives a cause that the admin sees on Manage festivals. A response that does not agree with this document gives a cause that ends with "The Slam Dunk app API possibly changed." Then use Clashfinder as the lineup source until the lineup source is changed.
