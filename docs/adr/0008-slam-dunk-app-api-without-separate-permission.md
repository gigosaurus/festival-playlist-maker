# Use the Slam Dunk app API without separate permission

The festival app API is the preferred lineup source (ADR-0004). The Slam Dunk app gets its lineup from the Festyvent API without a user account ([docs/lineup-sources/slam-dunk-app.md](../lineup-sources/slam-dunk-app.md)). The API is not documented. The information about it comes from the decompiled Android app.

Terms cover the app and its API. They are at festyvent.com/terms, and they changed last on 22 April 2025. The app links to festyvent.com/terms-and-conditions and to www.festyvent.com/terms-privacy, but on 29 November 2026 these addresses gave status 404. These parts of the terms apply:

- "Viruses and other misuse of festyvent": "you must not use or launch any automated systems such as 'robots', 'spiders' or load testers which access Festyvent."
- "Limits to our liability": Festyvent is only for domestic and private use, not for commercial or business purposes.
- "Intellectual property rights": users can take copies for their own reasonable use. Festyvent does not license third-party content, for example the content of a band.

The terms do not refer to an API, to scraping or to reverse engineering. The application is an automated system, so it does not agree with the robots clause. The project accepts this risk. The application is a personal project. It sends only the request that the app sends, with the same headers, to get data that the app shows to each user. It sends the request only when the admin asks for it, or for the daily lineup check: a maximum of 1 request for each published festival each day. With `If-None-Match`, a lineup that did not change gives status 304 and no body. The application therefore uses the API without separate permission from Clarifi Media.

## Rules for the application

- Send only the request in the lineup source document, with the headers of the app.
- Do not send requests to `members-api.festyvent.com`, to the `execute-api` addresses or to other endpoints of the app.
- Keep each lineup in the database. Get a lineup again only when the admin asks for it, or for the daily lineup check (#17): a maximum of 1 lineup for each published festival each day, until the festival starts. This rule changed in #22. Before, the daily lineup check was not permitted.
- Send the `ETag` of the last response in `If-None-Match`.
- When the API gives an error, stop and show the error to the admin. Do not try the request again automatically.
- Do not use the application for commercial purposes with this API.

## Consequences

- The use does not agree with the robots clause of the terms. If Clarifi Media or Slam Dunk asks the project to stop, the application must stop, and this ADR needs a change. Clashfinder is the fallback lineup source.
- A new app version can change the `eventId` identifier or the base address. Then the admin must get the new values from the app.
