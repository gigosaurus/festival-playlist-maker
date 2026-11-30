import { RequestLimitError, slamDunkAppEventBase, type HttpClient } from "./http-client.ts";
import type { LineupEntry, LineupRequest, LineupResult, SlamDunkAppSettings } from "./lineup-source.ts";
import { formatDateRange } from "./pages/format.ts";

// The lineup source for the API of the Slam Dunk app (Festyvent platform). The
// API is not documented. docs/lineup-sources/slam-dunk-app.md describes it, and
// ADR-0008 gives the rules. A recorded response is in test/fixtures/slam-dunk-app/.

// The app has this identifier as the string resource eventId. A new app version can change it.
// Version 6.0.3 has the identifier of Slam Dunk 2027. Version 5.1.2 had "53uPaVy9qHGSBqlGv2hjTs" (2026).
export const slamDunkAppEvent = "fHcz46JT3qDEtFfEQnxecJ";
export const slamDunkAppEventUrl = `${slamDunkAppEventBase}${slamDunkAppEvent}`;

// The headers of the app (fetchEvent). The app adds If-None-Match when it has an earlier response.
const appHeaders: Record<string, string> = { "cache-control": "max-age=0" };

// An area with this value of showInVip in its description is a stage.
const stageMark = "LINE UP";

// A tab of the app with this tabType shows the artists that have its tag (getArtistsByTag).
const artistTabType = "MULTIPLE_PERFORMERS";

export interface SlamDunkApp {
  getLineup(settings: SlamDunkAppSettings, request: LineupRequest): Promise<LineupResult>;
}

// True when the admin can choose the Slam Dunk app for the festival: the festival name is "Slam Dunk".
export function isSlamDunkFestival(name: string): boolean {
  return /^slam dunk( festival)?$/i.test(name.replace(/\s+/g, " ").trim());
}

export function createSlamDunkApp(httpClient: HttpClient): SlamDunkApp {
  return {
    async getLineup(_settings, request) {
      try {
        const headers = new Headers(appHeaders);
        if (request.version !== undefined) headers.set("if-none-match", request.version);
        const response = await send(httpClient, new Request(slamDunkAppEventUrl, { headers }));
        if (response.status === 304) {
          if (request.version === undefined) throw new ApiChange("The Slam Dunk app API gave status 304 to a request without If-None-Match.");
          return { outcome: "unchanged" };
        }
        let body: unknown;
        try {
          body = await response.json();
        } catch {
          throw new ApiChange("The Slam Dunk app response is not valid JSON.");
        }
        const etag = response.headers.get("etag");
        const result = readLineup(body, request.year);
        return etag ? { ...result, version: etag } : result;
      } catch (error) {
        if (error instanceof Failure) return { outcome: "failed", cause: error.message };
        throw error;
      }
    },
  };
}

const changed = "The Slam Dunk app API possibly changed. docs/lineup-sources/slam-dunk-app.md tells you what to do.";

// A failure that stops the lineup. The message is the cause for the admin.
class Failure extends Error {}

// A response that does not agree with the lineup source document.
class ApiChange extends Failure {
  constructor(problem: string) {
    super(`${problem} ${changed}`);
  }
}

async function send(httpClient: HttpClient, request: Request): Promise<Response> {
  let response: Response;
  try {
    response = await httpClient.send(request);
  } catch (error) {
    if (error instanceof RequestLimitError) throw new Failure(error.message);
    throw new Failure(`The application could not connect to the Slam Dunk app API: ${error instanceof Error ? error.message : String(error)}`);
  }
  // Amazon S3 gives status 403 for a file that does not exist.
  if (response.status === 403 || response.status === 404) {
    throw new ApiChange(
      `The Slam Dunk app API gave status ${response.status} for the event. A new app version can have a new event identifier. The application uses "${slamDunkAppEvent}".`,
    );
  }
  if (response.status !== 200 && response.status !== 304) {
    throw new Failure(`The Slam Dunk app API did not give the lineup (status ${response.status}).`);
  }
  return response;
}

// The stored festival is "Slam Dunk {year}". The response contains one festival,
// and it can be the festival of the previous year, before the app has the new lineup.
function readLineup(event: unknown, year: number): { outcome: "got"; lineup: { entries: LineupEntry[]; timezone: string } } {
  if (!isRecord(event)) throw new ApiChange("The response is not an event object.");
  const timezone = text(event.tz);
  if (timezone === undefined) throw new ApiChange('The event has no "tz" time zone.');
  const local = localTimeFormat(timezone);
  const start = instant(event.officialStart, "official start of the event");
  const end = instant(event.officialEnd, "official end of the event");
  if (start === undefined || end === undefined) throw new ApiChange('The event has no "officialStart" or "officialEnd".');
  const startDate = local(start).slice(0, 10);
  if (Number(startDate.slice(0, 4)) !== year) {
    const dates = formatDateRange(startDate, local(end).slice(0, 10));
    throw new Failure(`The Slam Dunk app has the festival of ${dates}, not the ${year} festival. The app does not have the ${year} lineup yet.`);
  }
  if (!Array.isArray(event.areas)) throw new ApiChange('The event has no "areas" list.');

  const entries: LineupEntry[] = [];
  for (const area of event.areas) {
    const stage = stageOf(area);
    if (stage === undefined) continue;
    if (!Array.isArray(area.lineup)) throw new ApiChange(`The stage ${stage.name} has no "lineup" list.`);
    for (const item of area.lineup) entries.push(...readLineupEntry(item, stage, local));
  }
  // Before the festival publishes the timetable, the stages have no lineup entries.
  // Then the lineup is the artists on the artist tabs of the app, without days, stages and set times.
  if (entries.length === 0) entries.push(...artistsOnArtistTabs(event));
  // An empty response does not replace a lineup.
  if (entries.length === 0) {
    throw new Failure(
      `The Slam Dunk app has no artists on its stages or its artist tabs. The festival possibly did not announce artists yet. If the app shows artists, the Slam Dunk app API possibly changed. docs/lineup-sources/slam-dunk-app.md tells you what to do.`,
    );
  }
  return { outcome: "got", lineup: { entries, timezone } };
}

// An artist tab is a tab in theme.tabConfig with tabType MULTIPLE_PERFORMERS and a tag.
// Like the app, it shows each artist in "performances" whose artistTag contains the tag.
// The tag changes each year, for example "sd26" in 2026 and "artist" in 2027.
function artistsOnArtistTabs(event: Record<string, unknown>): LineupEntry[] {
  const tabs = isRecord(event.theme) && Array.isArray(event.theme.tabConfig) ? event.theme.tabConfig : [];
  const tags = tabs.flatMap((tab: unknown) => {
    if (!isRecord(tab) || tab.tabType !== artistTabType) return [];
    const tag = text(tab.tag);
    return tag === undefined ? [] : [tag.toLowerCase()];
  });
  if (tags.length === 0) return [];
  if (!Array.isArray(event.performances)) throw new ApiChange('The event has no "performances" list.');

  const names = new Set<string>();
  for (const performance of event.performances) {
    if (!isRecord(performance)) throw new ApiChange("A performance of the event is not an object.");
    if (performance.artists === undefined || performance.artists === null) continue;
    if (!Array.isArray(performance.artists)) throw new ApiChange(`The "artists" of the performance ${String(performance.name)} is not a list.`);
    for (const each of performance.artists) {
      const artist = isRecord(each) && isRecord(each.artist) ? each.artist : undefined;
      const artistTag = typeof artist?.artistTag === "string" ? artist.artistTag.toLowerCase() : "";
      if (!tags.some((tag) => artistTag.includes(tag))) continue;
      const name = text(artist!.name);
      if (name === undefined) throw new ApiChange(`An artist of the performance ${String(performance.name)} has no name.`);
      names.add(name);
    }
  }
  return [...names].map((name) => ({ name }));
}

interface Stage {
  name: string;
  hideTimes: boolean;
}

// An area is a stage when its description (a JSON string) has showInVip "LINE UP".
// The other areas are pages of information or lists of food vendors.
function stageOf(area: unknown): (Stage & { lineup: unknown }) | undefined {
  if (!isRecord(area) || typeof area.description !== "string") return undefined;
  let description: unknown;
  try {
    description = JSON.parse(area.description);
  } catch {
    return undefined;
  }
  if (!isRecord(description) || description.showInVip !== stageMark) return undefined;
  const name = text(area.name);
  if (name === undefined) throw new ApiChange(`The stage ${String(area.idString)} has no name.`);
  return { name, hideTimes: description.hideTimesForPerformances === "yes" || area.hideTimesForPerformances === "yes", lineup: area.lineup };
}

// One lineup entry gives an entry for each artist of its performance. A
// performance without an artist, for example "CLOSING PARTY", gives no entry.
function readLineupEntry(item: unknown, stage: Stage, local: (date: Date) => string): LineupEntry[] {
  if (!isRecord(item) || !isRecord(item.performance)) throw new ApiChange(`A lineup entry of ${stage.name} has no performance.`);
  const performance = item.performance;
  if (performance.artists !== undefined && performance.artists !== null && !Array.isArray(performance.artists)) {
    throw new ApiChange(`The "artists" of the performance ${String(performance.name)} is not a list.`);
  }
  const names = (performance.artists ?? []).map((each: unknown) => {
    const name = isRecord(each) && isRecord(each.artist) ? text(each.artist.name) : undefined;
    if (name === undefined) throw new ApiChange(`An artist of the performance ${String(performance.name)} has no name.`);
    return name;
  });
  if (names.length === 0) return [];

  const start = instant(item.startTime, `start time of ${names[0]}`);
  const times: Omit<LineupEntry, "name"> = { stage: stage.name };
  if (start !== undefined) {
    // The app puts each lineup entry on the local date of its start time.
    const localStart = local(start);
    times.day = localStart.slice(0, 10);
    if (!stage.hideTimes) {
      times.start = localStart;
      // A length of 0 or less gives no end time. It is not an API change.
      if (typeof item.length === "number") {
        if (item.length > 0) times.end = local(new Date(start.getTime() + item.length * 60_000));
      } else if (item.length !== undefined && item.length !== null) {
        throw new ApiChange(`The length of the set of ${names[0]} is not a number of minutes: ${JSON.stringify(item.length).slice(0, 50)}.`);
      }
    }
  }
  return names.map((name) => ({ name, ...times }));
}

// The API gives times in UTC, for example "2026-05-23T11:35:00.000Z". A different
// format is an API change, because the set times are then not known.
function instant(value: unknown, subject: string): Date | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new ApiChange(`The ${subject} is not a time in the known format: ${JSON.stringify(value).slice(0, 50)}.`);
}

// The local time at the festival, as "YYYY-MM-DDTHH:MM".
function localTimeFormat(timezone: string): (date: Date) => string {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    throw new ApiChange(`The time zone of the event is not known: ${JSON.stringify(timezone).slice(0, 50)}.`);
  }
  return (date) => {
    const parts = format.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((each) => each.type === type)!.value;
    return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
  };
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
