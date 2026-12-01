# Use the Bloodstock app API without separate permission

The festival app API is the preferred lineup source (ADR-0004). The Bloodstock app gets its lineup from an API of Meliora Software Ltd without a user account ([docs/lineup-sources/bloodstock-app.md](../lineup-sources/bloodstock-app.md)). The API is not documented. The information about it comes from the configuration and the string table of the Android app.

On 30 November 2026, the project examined these terms:

- Meliora Software has no terms of use for the app. www.meliora.events/terms gave status 404. The app and its App Store page link only to the privacy policy at meliora.events/privacy (effective date 1 August 2023). The privacy policy has no rules about the use of the app or its API.
- The App Store has no licence of the app provider. The Apple Licensed Application End User License Agreement (Standard EULA) therefore applies to the iOS app. Clause (a) says: "You may not copy (except as permitted by this license and the Usage Rules), reverse-engineer, disassemble, attempt to derive the source code of, modify, or create derivative works of the Licensed Application". The clause has an exception where the law prohibits the restriction. The Standard EULA does not refer to automated systems.
- The Google Play Terms of Service (15 September 2025) permit "your personal, non-commercial use only". They do not refer to reverse engineering, to automated systems or to an API.
- The terms of bloodstock.uk.com (Amust4music Ltd) prohibit "using or redistributing the Data for the purposes of compiling databases, lists or directories". They apply only to the website. They do not refer to the app.

No terms prohibit automated requests to the API. The project read the string table and the configuration of the Android app, but it did not decompile the code. The Standard EULA prohibits reverse engineering of the iOS app. The project did not examine the iOS app. The project accepts the risk that Meliora Software does not agree with this examination.

The application is a personal project. It sends only the request that the app sends, to get data that the app shows to each user. It sends the request only when the admin asks for it, or for the daily lineup check: a maximum of 1 request for each published festival each day. The application therefore uses the API without separate permission from Meliora Software or from Bloodstock.

## Rules for the application

- Send only the request in the lineup source document: `getLineup` without a parameter.
- Do not send `getLineup` with the parameter `editionId`. The app has this parameter, but it is not known when the app sends it. On 1 December 2026, the project sent it one time to record the Bloodstock Open Air 2025 lineup for the tests (#24).
- Do not send requests to the other API Gateway address, to Supabase, to `updates.meliora.ltd` or to other endpoints of the app.
- Keep each lineup in the database. Get a lineup again only when the admin asks for it, or for the daily lineup check (#17): a maximum of 1 lineup for each published festival each day, until the festival starts.
- When the API gives an error, stop and show the error to the admin. Do not try the request again automatically.
- Do not use the application for commercial purposes with this API.
- Do not get the lineup from bloodstock.uk.com.

## Consequences

- If Meliora Software or Bloodstock asks the project to stop, the application must stop, and this ADR needs a change. Clashfinder is the fallback lineup source.
- The response contains only one festival: the current festival of the app. Between two Bloodstock Open Air festivals, it can contain a different festival, for example Winter Gathering. The lineup source must make sure that the response contains the correct festival. Until the app changes to the next Bloodstock Open Air, the lineup check of that festival fails with a cause, and the admin can use Clashfinder.
- A new app version can change the base address. Then the admin must get the new address from the app.
