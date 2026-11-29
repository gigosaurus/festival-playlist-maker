import { downloadAppApiBase, RequestLimitError, type HttpClient } from "./http-client.ts";
import type { DownloadAppSettings, LineupEntry, LineupResult } from "./lineup-source.ts";
import type { Settings } from "./settings.ts";

// The lineup source for the API of the Download Festival app. The API is not
// documented. docs/lineup-sources/download-app.md describes it, and ADR-0007
// gives the rules. The HTTP client adds the x-protect value and the pause
// between requests. Recorded responses are in test/fixtures/download-app/.

// The app has these identifiers as string resources (festivalRouteIdentifier and
// editionRouteIdentifier). A new app version can change them.
export const downloadAppFestival = "downloadfestival";
export const downloadAppEdition = "downloadfestival2026";
// The app version that the discovery used. The API gets it in x-app-version.
export const downloadAppVersion = "13.4.2";

export const downloadAppEditionUrl = `${downloadAppApiBase}events/${downloadAppFestival}/editions/${downloadAppEdition}`;
export const downloadAppStagesUrl = `${downloadAppEditionUrl}/stages?max_per_page=250`;
export const downloadAppArtistsUrl = `${downloadAppEditionUrl}/artists?include_related=true&max_per_page=250`;

// The artist list had 2 pages on 19 November 2026. More pages than this show an API change.
export const maximumArtistPages = 20;

// The headers of the app (HeaderInterceptor), without x-protect.
const appHeaders: Record<string, string> = {
  accept: "application/json",
  "content-type": "application/json",
  "accept-language": "en",
  "x-platform": "android",
  "x-app-version": downloadAppVersion,
  "x-os-version": "35",
  "x-event-identifier": downloadAppFestival,
  "x-edition-identifier": downloadAppEdition,
  "user-agent": "okhttp/4.12.0",
};

const timezone = "Europe/London";

export interface DownloadApp {
  // False when the .env file has no DOWNLOAD_APP_KEY. Then getLineup sends no request.
  available: boolean;
  getLineup(settings: DownloadAppSettings): Promise<LineupResult>;
}

// True when the admin can choose the Download app for the festival: the festival name is "Download".
export function isDownloadFestival(name: string): boolean {
  return /^download( festival)?$/i.test(name.replace(/\s+/g, " ").trim());
}

export function createDownloadApp(httpClient: HttpClient, settings: Settings): DownloadApp {
  const available = settings.downloadAppKey !== undefined;
  return {
    available,
    async getLineup() {
      if (!available) {
        return { outcome: "failed", cause: `The application cannot use the Download app. ${checkSettings}` };
      }
      try {
        const edition = await getJson(httpClient, downloadAppEditionUrl, "the edition");
        const stages = await getJson(httpClient, downloadAppStagesUrl, "the stages");
        const artists: unknown[] = [];
        let url: string | undefined = downloadAppArtistsUrl;
        for (let page = 1; url !== undefined; page++) {
          if (page > maximumArtistPages) {
            throw new ApiChange(`The artist list has more than ${maximumArtistPages} pages.`);
          }
          const body = await getJson(httpClient, url, "the artists");
          artists.push(...dataList(body, "artist list"));
          url = nextPage(body);
        }
        return readLineup(edition, stages, artists);
      } catch (error) {
        if (error instanceof Failure) return { outcome: "failed", cause: error.message };
        throw error;
      }
    },
  };
}

const checkSettings =
  "Check DOWNLOAD_APP_KEY in the .env file. docs/lineup-sources/download-app.md tells you how to get the value.";
const changed = "The Download app API possibly changed. docs/lineup-sources/download-app.md tells you what to do.";

// A failure that stops the lineup. The message is the cause for the admin.
class Failure extends Error {}

// A response that does not agree with the lineup source document.
class ApiChange extends Failure {
  constructor(problem: string) {
    super(`${problem} ${changed}`);
  }
}

async function getJson(httpClient: HttpClient, url: string, subject: string): Promise<unknown> {
  let response: Response;
  try {
    response = await httpClient.send(new Request(url, { headers: appHeaders }));
  } catch (error) {
    if (error instanceof RequestLimitError) throw new Failure(error.message);
    throw new Failure(`The application could not connect to the Download app API: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new Failure(`The Download app API refused the x-protect value (status ${response.status}). A new app version can have a new value. ${checkSettings}`);
  }
  if (response.status === 404) {
    throw new ApiChange(
      `The Download app API gave status 404 for ${subject}. A new app version can have new identifiers. The application uses the edition "${downloadAppEdition}".`,
    );
  }
  if (response.status !== 200) {
    throw new Failure(`The Download app API did not give ${subject} (status ${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new ApiChange(`The Download app response for ${subject} is not valid JSON.`);
  }
}

function dataList(body: unknown, subject: string): unknown[] {
  if (!isRecord(body) || !Array.isArray(body.data)) throw new ApiChange(`The ${subject} has no "data" list.`);
  return body.data;
}

// The address of the next page. The application follows only an address of the artist list.
function nextPage(body: unknown): string | undefined {
  const links = isRecord(body) ? body._links : undefined;
  const next = isRecord(links) ? links.next : undefined;
  if (next === undefined || next === null) return undefined;
  if (typeof next !== "string" || !next.startsWith(`${downloadAppEditionUrl}/artists?`)) {
    throw new ApiChange("The next page of the artist list is not an address of the artist list.");
  }
  return next;
}

function readLineup(edition: unknown, stagesBody: unknown, artists: unknown[]): LineupResult {
  if (!isRecord(edition) || !Array.isArray(edition.dates)) throw new ApiChange('The edition has no "dates" list.');
  // A performance refers to its day and its stage by ID.
  const days = new Map<number, string>();
  for (const date of edition.dates) {
    if (!isRecord(date) || typeof date.id !== "number") continue;
    const start = instant(date.start_date, "day start");
    if (start !== undefined) days.set(date.id, localTime(start).slice(0, 10));
  }
  const stages = new Map<number, string>();
  for (const stage of dataList(stagesBody, "stage list")) {
    if (!isRecord(stage) || typeof stage.id !== "number" || stage.deleted_at != null || stage.published !== true) continue;
    const name = text(stage.name);
    if (name !== undefined) stages.set(stage.id, name);
  }

  const entries: LineupEntry[] = [];
  for (const artist of artists) {
    // The list contains deleted artists. A deleted artist has only "id" and "deleted_at".
    if (!isRecord(artist) || artist.deleted_at != null || artist.published !== true) continue;
    const name = text(artist.name);
    if (name === undefined) throw new ApiChange(`The published artist ${String(artist.id)} has no name.`);
    if (artist.performances !== undefined && !Array.isArray(artist.performances)) {
      throw new ApiChange(`The "performances" of ${name} is not a list.`);
    }
    const performances = (artist.performances ?? []).filter(
      (performance): performance is Record<string, unknown> =>
        isRecord(performance) && performance.deleted_at == null && performance.is_placeholder !== true,
    );
    if (performances.length === 0) entries.push({ name });
    for (const performance of performances) entries.push(readPerformance(name, performance, days, stages));
  }
  // An empty response does not replace a lineup.
  if (entries.length === 0) return { outcome: "failed", cause: "The Download app has no published artists." };
  return { outcome: "got", lineup: { entries, timezone } };
}

function readPerformance(name: string, performance: Record<string, unknown>, days: Map<number, string>, stages: Map<number, string>): LineupEntry {
  const entry: LineupEntry = { name };
  const day = typeof performance.date_id === "number" ? days.get(performance.date_id) : undefined;
  if (day !== undefined) entry.day = day;
  const stage = typeof performance.stage_id === "number" ? stages.get(performance.stage_id) : undefined;
  if (stage !== undefined) entry.stage = stage;
  const start = performance.hide_start_time === true ? undefined : instant(performance.start_time, `start time of ${name}`);
  const end = performance.hide_end_time === true ? undefined : instant(performance.end_time, `end time of ${name}`);
  if (start !== undefined) entry.start = localTime(start);
  if (end !== undefined) entry.end = localTime(end);
  return entry;
}

// The API gives times as ISO 8601 with an offset, for example "2026-06-10T05:00:00+00:00".
// A different format is an API change, because the set times are then not known.
function instant(value: unknown, subject: string): Date | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new ApiChange(`The ${subject} is not a time in the known format: ${JSON.stringify(value).slice(0, 50)}.`);
}

const londonFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: timezone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// The local time at the festival, as "YYYY-MM-DDTHH:MM".
function localTime(date: Date): string {
  const parts = londonFormat.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((each) => each.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Trimmed text with each run of white space as one space, or undefined when it is empty.
function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const result = value.replace(/\s+/g, " ").trim();
  return result === "" ? undefined : result;
}
