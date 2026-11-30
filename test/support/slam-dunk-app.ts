import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RecordedResponse } from "./fake-http-client.ts";

// The recorded Slam Dunk app response. test/fixtures/slam-dunk-app/README.md tells
// how it was recorded.
const eventFile = readFileSync(join(import.meta.dirname, "..", "fixtures", "slam-dunk-app", "event.json"), "utf8");

// The ETag of the recorded response.
export const recordedEtag = '"0ce0c1b6a5a1baa3b1c21b01934dc7ed"';

export const eventResponse: RecordedResponse = {
  headers: { "content-type": "application/json", etag: recordedEtag },
  body: eventFile,
};

// On 29 November 2026, the 6 stages had 102 lineup entries. 2 entries were "CLOSING
// PARTY", which has no artist. Each of the 50 artists plays on each of the 2 days.
export const recordedArtistCount = 50;
export const recordedEntryCount = 100;

// The recorded response contains Slam Dunk 2026 (23 and 24 May 2026).
export const recordedYear = 2026;

// The recorded event with a change, for a test of a different response.
export function eventWith(change: (event: Record<string, any>) => void): RecordedResponse {
  const event = JSON.parse(eventFile) as Record<string, any>;
  change(event);
  return { ...eventResponse, body: JSON.stringify(event) };
}

// The stage areas of an event: each area with showInVip "LINE UP" in its description.
export function stageAreas(event: Record<string, any>): Record<string, any>[] {
  return (event.areas as Record<string, any>[]).filter((area) => {
    try {
      return JSON.parse(area.description).showInVip === "LINE UP";
    } catch {
      return false;
    }
  });
}
