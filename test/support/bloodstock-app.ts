import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RecordedResponse } from "./fake-http-client.ts";

// The recorded Bloodstock app responses. test/fixtures/bloodstock-app/README.md tells
// how they were recorded. fetch decompresses the gzip response, so each recorded body is the JSON.
function fixture(name: string): string {
  return readFileSync(join(import.meta.dirname, "..", "fixtures", "bloodstock-app", name), "utf8");
}
const currentFile = fixture("getLineup.json");
const edition2025File = fixture("edition-2025.json");

// The response to the request of the app on 30 November 2026. The current festival
// of the app is Winter Gathering 2026 (5 December 2026), not Bloodstock Open Air.
export const winterGatheringResponse: RecordedResponse = {
  headers: { "content-type": "application/json" },
  body: currentFile,
};

// The response for the edition of Bloodstock Open Air 2025 (7 to 10 August 2025).
// It has the same structure as the response for the current festival.
export const bloodstock2025Response: RecordedResponse = {
  headers: { "content-type": "application/json" },
  body: edition2025File,
};

export const recordedYear = 2025;

// The 2025 response has 200 lineup entries. 28 are on the stage "Signing Tent".
// The other 172 entries have 154 names.
export const recordedEntryCount = 172;
export const recordedNameCount = 154;

// The recorded 2025 response with a change, for a test of a different response.
export function bloodstock2025With(change: (body: Record<string, any>) => void): RecordedResponse {
  const body = JSON.parse(edition2025File) as Record<string, any>;
  change(body);
  return { ...bloodstock2025Response, body: JSON.stringify(body) };
}

// The first lineup entry of a band on a stage that is not "Signing Tent".
export function bookingOf(body: Record<string, any>, band: string): Record<string, any> {
  return (body.bookings as Record<string, any>[]).find((booking) => booking.band.name === band && !booking.stage.name.includes("Signing"))!;
}
