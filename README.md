# Festival Playlist Maker

Festival Playlist Maker makes a Spotify playlist from the lineup of a festival. The specification is in issue #1. The terms are in [GLOSSARY.md](GLOSSARY.md), and the decisions are in [docs/adr/](docs/adr/).

## Configuration

The application gets its Spotify, Clashfinder, MusicBrainz and setlist.fm settings from a `.env` file in the repository root. Git and Docker do not copy this file. Make the file on each computer that runs the application:

```sh
SPOTIFY_CLIENT_ID=<client ID>
ADMIN_SPOTIFY_USER_ID=<Spotify user ID>
CLASHFINDER_USERNAME=<Clashfinder username>
CLASHFINDER_PRIVATE_KEY=<Clashfinder private key>
MUSICBRAINZ_CONTACT=<email address or web address>
SETLIST_FM_API_KEY=<setlist.fm API key>
```

|Variable|Value|
|-|-|
|`SPOTIFY_CLIENT_ID`|The client ID of the Spotify developer app. It is in the Spotify Developer Dashboard, at *Settings → Basic Information*.|
|`ADMIN_SPOTIFY_USER_ID`|The Spotify user ID of the admin. It is the *Username* at spotify.com/account/overview. The display name is not the user ID.|
|`SPOTIFY_REDIRECT_URI`|Optional. The address to which Spotify sends the browser after the log in. The default is `http://127.0.0.1:3000/log-in/callback`. On a server, use the HTTPS address of the application, for example `https://playlists.your-domain/log-in/callback`.|
|`CLASHFINDER_USERNAME`|The username of the Clashfinder account of the admin. It is the username that you use to log in at clashfinder.com. The account password is not necessary.|
|`CLASHFINDER_PRIVATE_KEY`|The private key of the Clashfinder account. Log in to Clashfinder. Then open clashfinder.com/pages/api. The page shows the private key.|
|`MUSICBRAINZ_CONTACT`|An email address or a web address of the admin. Each MusicBrainz request sends it in the User-Agent header, as the MusicBrainz API rules require. MusicBrainz uses it only to contact you when the application causes a problem. MusicBrainz can block an application that sends no contact.|
|`DOWNLOAD_APP_KEY`|Optional. The `x-protect` value of the Download Festival app. With it, the admin can choose the Download app as the lineup source of a Download festival. [docs/lineup-sources/download-app.md](docs/lineup-sources/download-app.md) tells you how to get the value from the Android app.|
|`SETLIST_FM_API_KEY`|The setlist.fm API key. Log in to setlist.fm, then apply for a key at setlist.fm/settings/api. setlist.fm permits only non-commercial use of the API. The application uses the setlists to calculate the predicted songs (ADR-0002).|

Add the redirect URI to the Spotify developer app, at *Settings → Basic Information → Redirect URIs*. The two values must be the same text. Spotify accepts an HTTP address only for a loopback address. Use `127.0.0.1`, not `localhost`.

Open the application at the same host as the redirect URI. If the host is different, the log in fails, because the browser keeps the log in values for each host.

### Stay logged in

A session stays for 365 days after the last visit. The browser keeps the session cookie for each host, and the database keeps the session. If the browser goes to a different host or the server uses a different database, the Log in page shows. Each log in then replaces the session cookie, so the session in the first database is also lost. To prevent this:

- Always open `http://127.0.0.1:3000`. Do not open `http://localhost:3000`. These are two different hosts, and each has its own cookies.
- Before you start the application in a different git worktree, copy the database file of your main checkout to the `data/` directory of the worktree. The copy has your session, so you stay logged in.
- Do not use a different `PORT` to keep the sessions apart. The browser sends the same cookies to each port of a host.

The Spotify account that owns the developer app has the admin role. Add each other user to the app in the Spotify Developer Dashboard, at *User Management*. Spotify needs the name and the email address of the Spotify account of each user.

The application does not use the client secret (ADR-0001). Do not put the client secret in the .env file or in the repository.

Clashfinder is the fallback lineup source (ADR-0004, ADR-0006). Do not put the Clashfinder private key or the Download app key in the repository (ADR-0007).

Do not put the setlist.fm API key in the repository. The setlist.fm API terms do not permit you to give the key to a different person.

## Run in a container

Docker Compose builds the container and starts the application on port 3000:

```sh
docker compose up --build
```

The database file is on the `festival-playlist-maker_database` volume, at `/data/festival-playlist-maker.sqlite` in the container. The application creates or migrates the database schema when it starts.

The container port is open only on `127.0.0.1`. Set `HOST_PORT` in the .env file to use a different port on the computer.

## Deploy to a server

The deploy scripts copy the last commit to a server over SSH and start it with Docker Compose. The server must have Docker, the Docker Compose plugin and a reverse proxy that gives the HTTPS address.

Before the first deploy, prepare the server one time. Copy the setup script to the server and run it as the deploy user:

```sh
scp scripts/setup-server.sh user@host:
ssh -t user@host bash setup-server.sh
```

The default deploy directory is `/opt/festival-playlist-maker`. To use a different directory, add `--path <directory>`. The script makes the directory and an empty `.env` file in it. Then do these steps on the server:

1. Add the settings to the `.env` file in the deploy directory (see [Configuration](#configuration)).
2. Set `SPOTIFY_REDIRECT_URI` to the HTTPS address of the application.
3. Configure the reverse proxy to send the requests to `http://127.0.0.1:3000`, or to the `HOST_PORT` in the `.env` file.

To deploy, commit the changes. Then run this command on your computer:

```sh
scripts/deploy.sh user@host
```

The deploy does these steps:

1. It builds the image `festival-playlist-maker:<commit>` on the server.
2. It makes a backup of the database in `/data/backups/` on the database volume.
3. It starts the new release and checks that the application answers in 60 seconds.
4. If the application does not answer, it starts the previous release again.
5. It keeps the last 5 releases and the last 5 database backups. Set `KEEP_RELEASES` to keep a different number.

The comment at the start of `scripts/deploy.sh` gives the other settings, for example `DEPLOY_SSH_PORT` and `DEPLOY_SSH_KEY`.

### Deploy from GitHub Actions

The `deploy` job in `.github/workflows/ci.yml` runs `scripts/deploy.sh` after each push to `main`. It starts only when the `test` job and the `docker` job pass. A manual run of the CI workflow also deploys, from any branch.

The job uses these secrets of the `production` environment in the GitHub repository:

|Secret|Value|
|-|-|
|`DEPLOY_HOST`|The host name or the IP address of the server.|
|`DEPLOY_USER`|The deploy user on the server. This is the user that ran `setup-server.sh`.|
|`DEPLOY_SSH_KEY`|A private SSH key without a passphrase. Add its public key to `~/.ssh/authorized_keys` of the deploy user.|
|`DEPLOY_KNOWN_HOSTS`|The host keys of the server. Run `ssh-keyscan <host>` and examine the output before you use it.|
|`DEPLOY_PATH`|Optional. The deploy directory. If it is empty, the job uses the directory that `setup-server.sh` recorded.|

Set the `DEPLOY_SSH_PORT` variable of the environment if the SSH port is not 22.

## Run without a container

You need Node.js 26 or later. Node.js runs the TypeScript files directly, so there is no build step.

```sh
npm install
npm start
```

The database file is `data/festival-playlist-maker.sqlite`. Set `DATABASE_PATH` to use a different file, and `PORT` to use a different port.

## Tests

Install the Playwright browser once:

```sh
npx playwright install chromium
```

Then run all of the tests:

```sh
npm test
```

The test run has three parts:

- `npm run typecheck`: the TypeScript compiler checks the types.
- `npm run test:modules`: module tests with a real SQLite file in a temporary directory.
- `npm run test:e2e`: Playwright tests against the running application. They include the standards test (`test/e2e/standards.spec.ts`).

The Playwright tests run in parallel. Each Playwright worker starts its own test server (`test/support/test-server.ts`) on a free port, with its own database and fakes. Local runs do not record traces, because traces make the tests slower. To get the trace of a failed test, run the failed tests again with a trace:

```sh
npx playwright test --last-failed --trace on
```

No test sends a request to an external service. The application gets its HTTP client and its clock by injection. The tests use `FakeHttpClient` and `FakeClock` from `test/support/`. In module tests, the global `fetch` function fails. In Playwright tests, the browser can load files only from the test server.

The Clashfinder tests use recorded Clashfinder responses in `test/fixtures/clashfinder/`. When the Clashfinder API changes, record the responses again. The README in that directory tells you how. The artist match tests use recorded MusicBrainz responses in `test/fixtures/musicbrainz/` in the same way. The recorded Download app responses for the Download lineup source are in `test/fixtures/download-app/`. The recorded Slam Dunk app responses for the Slam Dunk lineup source are in `test/fixtures/slam-dunk-app/`. The Slam Dunk app needs no setting in the .env file. The recorded Bloodstock app responses for the Bloodstock lineup source are in `test/fixtures/bloodstock-app/`. The Bloodstock app needs no setting in the .env file.
