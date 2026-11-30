# Slam Dunk app API

This document describes how the Slam Dunk app gets the lineup. The application can use this API as the lineup source for Slam Dunk (ADR-0004, ADR-0008). The API is not documented. The information comes from the Android app (`com.clarifimedia.festyvent.slamdunk`), version 5.1.2 and version 6.0.3. It also comes from requests on 29 and 30 November 2026.

## Source of the information

The app is a React Native app on the Festyvent platform of Clarifi Media. Its code is Hermes bytecode in `assets/index.android.bundle`. The information comes from the decompiled bundle (`hermes-dec`) and from the resources of the app:

| Item | Source in the app |
|---|---|
| Base address | `eventBaseUrl` in the configuration module of the bundle |
| Festival identifier | String resource `eventId` |
| Request and headers | Function `fetchEvent` |
| Stages and days | Functions `filterAreasByDay` and `getDays` |
| Artists and Spotify addresses | Functions `getMainArtists`, `getArtistsByTag`, `getLineupsForArtist` and `getSpotifyUrl` |
| Artist tabs | Function `ArtistGridScreen` |

## Request

The app gets all the data of the festival in one request:

`GET https://services2.festyvent.com/festyvent/ws/event/fHcz46JT3qDEtFfEQnxecJ`

The last part of the address is the `eventId` string resource. Each festival year has a new identifier, and an app update gives it:

| App version | `eventId` | Festival |
|---|---|---|
| 5.1.2 | `53uPaVy9qHGSBqlGv2hjTs` | Slam Dunk 2026 (23 and 24 May 2026) |
| 6.0.3 | `fHcz46JT3qDEtFfEQnxecJ` | Slam Dunk 2027 (29 and 30 May 2027) |

The address of the earlier year continues to work. The lineup source uses the identifier of the latest app version. Other festivals on the Festyvent platform use the same address with a different identifier.

The response is a static JSON file. Amazon S3 keeps the file, and CloudFront sends it. On 30 November 2026, the 2027 file had 95,386 bytes.

The app uses other services for user accounts, schedules, push notifications, analytics and merchandise. In version 6.0.3, these services are on `members-api`, `authapi`, `pushapi`, `utilities`, `gamification`, `klaviyoapi` and `seetickets-api` on `festyvent.com`. The app also uses an `execute-api.eu-west-1.amazonaws.com` address, CrowdPredict and Shopify. The lineup source must not send requests to them.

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
| `event` | `idString`, `name`, `officialStart`, `officialEnd`, `tz`, `_updatedAt`, `areas`, `zones`, `performances`, `theme` |
| Area | `idString`, `name`, `order`, `description`, `lineup` |
| Lineup entry | `idString`, `startTime`, `startString`, `length`, `stageId`, `performance` |
| Performance | `idString`, `name`, `artists` |
| Artist (`performance.artists[].artist`) | `idString`, `name`, `priority`, `artistTag`, `urls` |
| Tab (`theme.tabConfig[]`) | `label`, `tabType`, `tag` |

### Stages

An area is a stage, a page of information or a list of food vendors. The `description` field of an area is a JSON string. A stage has `"showInVip": "LINE UP"` in it. Use only these areas. On 29 November 2026, 6 of the 57 areas in the 2026 file were stages. On 30 November 2026, the 2027 file had 1 area, "Main Stage", with no lineup entries.

### Days

The API has no day object. The app makes the days from `officialStart` and `officialEnd`. It puts each lineup entry on the date of its `startTime` in the `tz` time zone (`Europe/London`).

Slam Dunk has two sites. Saturday is Slam Dunk South in Hatfield, and Sunday is Slam Dunk North in Leeds. The `zones` field gives the two site names. The two days have the same stages and the same performances.

### Set times

`startTime` is in UTC. `startString` is the same time in local time, for example `2026/05/23 12:35`. `length` is the duration in minutes. `endTime` is not in the lineup entries, so the end time is `startTime` plus `length`.

### Artists

The app shows the artists on two types of tab:

- A tab with `tabType` `PERFORMERS` shows the artists in the `lineup` of each stage (`getMainArtists`).
- A tab with `tabType` `MULTIPLE_PERFORMERS` (an artist tab) shows the artists in `performances` that have its `tag` (`getArtistsByTag`). An artist has the tag when its `artistTag` contains the tag. The comparison ignores case.

The ARTISTS tab of the app is an artist tab. Its tag changes each year: `sd26` in the 2026 file and `artist` in the 2027 file. The 2027 file also has a tab "Test artist" with the tag `xxxx`. No artist has this tag.

The lineup source uses the artists on the stages. When the stages have no lineup entries, it uses the artists on the artist tabs. These artists have no day, stage or set times. When the stages have lineup entries, do not use `performances`. On 29 November 2026, three artists with the tag `sd26` were only in `performances`, and the app did not show them on a stage.

Some performances do not have an artist, for example "CLOSING PARTY". An artist can have a Spotify address in `urls`. The entry has `"name": "Spotify"` and a `link` such as `https://open.spotify.com/artist/<ID>?si=...`. On 29 November 2026, 34 of the 51 performances on the stages had a Spotify address.

## Days, stages and set times

The festival announces artists before it publishes the timetable. Until the timetable, the stages have no lineup entries, and the lineup has artists only. The app shows "Set times coming soon." The stages and the lineup entries appear when the festival publishes the timetable.

On 30 November 2026, the 2027 file has 48 artists on the artist tab, and no stages with lineup entries. The file changed last on 11 November 2026. The 2026 file has days, stages and set times.

The area field `hideTimesForPerformances` can hide the times of a stage. On 29 November 2026, its value was `no` on each stage. Record the response again when the 2027 timetable appears.

## Change detection

These changes show that the API changed:

- The request gives a status other than 200 or 304. A new identifier in a new app version can cause this.
- The response does not have the structure or the fields in this document. The lineup source tests use the recorded responses in `test/fixtures/slam-dunk-app/`. Record the responses again with `record.sh` and run the tests.
- No area has `"showInVip": "LINE UP"`, and no tab has `"tabType": "MULTIPLE_PERFORMERS"`, but the app shows a lineup.
- A new app version has a different `eventBaseUrl`. The `ws/event` part of the address is not versioned.
- A new app version has a different `eventId`. Before each festival year, get the latest app and compare its `eventId` with `slamDunkAppEvent` in `src/slam-dunk-app.ts`. The lineup check of a new festival year gives "The app does not have the {year} lineup yet" until the identifier changes.

To find a lineup change, send the request with the `ETag` of the last response in `If-None-Match`. A status 304 shows that the lineup did not change.
