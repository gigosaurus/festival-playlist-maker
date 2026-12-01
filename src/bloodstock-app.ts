import { bloodstockAppLineupUrl, RequestLimitError, type HttpClient } from "./http-client.ts";
import type { BloodstockAppSettings, LineupEntry, LineupRequest, LineupResult } from "./lineup-source.ts";
import { formatDateRange } from "./pages/format.ts";

// The lineup source for the API of the Bloodstock app (Meliora Software). The API
// is not documented. docs/lineup-sources/bloodstock-app.md describes it, and
// ADR-0009 gives the rules. A recorded response is in test/fixtures/bloodstock-app/.

// The API gives no time zone. getMisc gives TIMEZONE "Europe/London".
const timezone = "Europe/London";

// A lineup entry on a stage with this text in its name is a signing session of a
// band, for example on "Signing Tent". The band also has a performance.
const signingStage = /signing/i;

// A set that starts before this local hour is on the festival day before, for
// example a set from 00:00 to 02:00 after the last day.
const dayStartHour = 6;

export interface BloodstockApp {
  getLineup(settings: BloodstockAppSettings, request: LineupRequest): Promise<LineupResult>;
}

// True when the admin can choose the Bloodstock app for the festival: the festival
// name is "Bloodstock" or "Bloodstock Open Air".
export function isBloodstockFestival(name: string): boolean {
  return /^bloodstock( open air)?$/i.test(name.replace(/\s+/g, " ").trim());
}

export function createBloodstockApp(httpClient: HttpClient): BloodstockApp {
  return {
    async getLineup(_settings, request) {
      try {
        const response = await send(httpClient);
        let body: unknown;
        try {
          body = await response.json();
        } catch {
          throw new ApiChange("The Bloodstock app response is not valid JSON.");
        }
        return readLineup(body, request);
      } catch (error) {
        if (error instanceof Failure) return { outcome: "failed", cause: error.message };
        throw error;
      }
    },
  };
}

const changed = "The Bloodstock app API possibly changed. docs/lineup-sources/bloodstock-app.md tells you what to do.";

// A failure that stops the lineup. The message is the cause for the admin.
class Failure extends Error {}

// A response that does not agree with the lineup source document.
class ApiChange extends Failure {
  constructor(problem: string) {
    super(`${problem} ${changed}`);
  }
}

// The request has no headers and no parameters. fetch decompresses the gzip response.
async function send(httpClient: HttpClient): Promise<Response> {
  let response: Response;
  try {
    response = await httpClient.send(new Request(bloodstockAppLineupUrl));
  } catch (error) {
    if (error instanceof RequestLimitError) throw new Failure(error.message);
    throw new Failure(`The application could not connect to the Bloodstock app API: ${error instanceof Error ? error.message : String(error)}`);
  }
  // API Gateway gives status 403 or 404 for a path that does not exist.
  if (response.status === 403 || response.status === 404) {
    throw new ApiChange(`The Bloodstock app API gave status ${response.status} for the lineup. A new app version can have a new address.`);
  }
  if (response.status !== 200) throw new Failure(`The Bloodstock app API did not give the lineup (status ${response.status}).`);
  return response;
}

// The response contains one festival: the current festival of the app. It can be a
// different festival, for example Winter Gathering in December.
function readLineup(body: unknown, request: LineupRequest): { outcome: "got"; lineup: { entries: LineupEntry[]; timezone: string } } {
  if (!isRecord(body)) throw new ApiChange("The response is not a lineup object.");
  if (!isRecord(body.clashfinder)) throw new ApiChange('The response has no "clashfinder" object.');
  const name = text(body.clashfinder.name);
  if (name === undefined) throw new ApiChange('The response has no festival name in "clashfinder".');
  if (!Array.isArray(body.bookings)) throw new ApiChange('The response has no "bookings" list.');

  const local = localTimeFormat();
  const bookings = body.bookings.map((booking: unknown) => readBooking(booking, local));
  const days = bookings.flatMap((booking) => (booking.day === undefined ? [] : [booking.day])).sort();
  checkFestival(name, days, request);

  // The lineup also contains events that are not artists, for example parties and
  // cinema. The admin marks them "no match", as on a Clashfinder page.
  const entries = bookings.filter((booking) => !booking.signing).map(({ signing: _, ...entry }) => entry);
  // An empty response does not replace a lineup.
  if (entries.length === 0) {
    throw new Failure(
      `The Bloodstock app has no artists for ${name}. The festival possibly did not announce artists yet. If the app shows artists, the Bloodstock app API possibly changed. docs/lineup-sources/bloodstock-app.md tells you what to do.`,
    );
  }
  return { outcome: "got", lineup: { entries, timezone } };
}

// The festival in the response must be Bloodstock Open Air, in the year of the stored
// festival. The year comes from the end of the festival name, for example
// "Bloodstock Open Air 2025", or from the first day of the lineup.
function checkFestival(name: string, days: string[], request: LineupRequest): void {
  const match = /^(.*?)\s*\b(\d{4})$/.exec(name);
  const year = match ? Number(match[2]) : days[0] !== undefined ? Number(days[0].slice(0, 4)) : undefined;
  if (year === undefined) throw new ApiChange(`The festival name "${name}" has no year, and the lineup entries have no days.`);
  if (isBloodstockFestival(match ? match[1]! : name) && year === request.year) return;
  const dates = days.length > 0 ? ` (${formatDateRange(days[0]!, days.at(-1)!)})` : "";
  throw new Failure(
    `The Bloodstock app has ${name}${dates}, not ${request.name} ${request.year}. The app does not have the lineup of ${request.name} ${request.year} yet.`,
  );
}

interface Booking extends LineupEntry {
  signing: boolean;
}

// One lineup entry. A lineup entry without set times or a stage gives the name only.
function readBooking(booking: unknown, local: (date: Date) => string): Booking {
  if (!isRecord(booking)) throw new ApiChange("A lineup entry in \"bookings\" is not an object.");
  const name = isRecord(booking.band) ? text(booking.band.name) : undefined;
  if (name === undefined) throw new ApiChange(`The lineup entry ${String(booking.id)} has no band name.`);
  const entry: Booking = { name, signing: false };
  if (booking.stage !== undefined && booking.stage !== null) {
    const stage = isRecord(booking.stage) ? text(booking.stage.name) : undefined;
    if (stage === undefined) throw new ApiChange(`The stage of ${name} has no name.`);
    entry.stage = stage;
    entry.signing = signingStage.test(stage);
  }
  // The day comes from the start time. "date" is the day of the end time, so a set
  // from 23:00 to 00:30 has the next day in "date".
  const start = instant(booking.startTime, `start time of ${name}`);
  if (start !== undefined) {
    entry.day = local(new Date(start.getTime() - dayStartHour * 60 * 60_000)).slice(0, 10);
    entry.start = local(start);
    const end = instant(booking.endTime, `end time of ${name}`);
    if (end !== undefined && end > start) entry.end = local(end);
  }
  return entry;
}

// The API gives times with an offset, for example "2026-12-05T17:50:00.000+00:00".
// A different format is an API change, because the set times are then not known.
function instant(value: unknown, subject: string): Date | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new ApiChange(`The ${subject} is not a time in the known format: ${JSON.stringify(value).slice(0, 50)}.`);
}

// The local time at the festival, as "YYYY-MM-DDTHH:MM".
function localTimeFormat(): (date: Date) => string {
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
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
