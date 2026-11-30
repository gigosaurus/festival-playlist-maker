import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RecordedResponse } from "./fake-http-client.ts";

// The recorded Slam Dunk app responses. test/fixtures/slam-dunk-app/README.md tells
// how they were recorded.
function fixture(name: string): string {
  return readFileSync(join(import.meta.dirname, "..", "fixtures", "slam-dunk-app", name), "utf8");
}
const eventFile = fixture("event-2026.json");
const event2027File = fixture("event-2027.json");

// The ETag of the recorded 2026 response.
export const recordedEtag = '"0ce0c1b6a5a1baa3b1c21b01934dc7ed"';

// The response of the Slam Dunk 2026 event, with the published timetable.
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

// The ETag of the recorded 2027 response.
export const recorded2027Etag = '"8a5bd4e685b0d3c6a2331e2a16ca8e2f"';

// The response of the Slam Dunk 2027 event, before the timetable: the stages have no
// lineup entries. On 30 November 2026, the artist tab (tag "artist") had 48 artists.
export const event2027Response: RecordedResponse = {
  headers: { "content-type": "application/json", etag: recorded2027Etag },
  body: event2027File,
};
export const recorded2027ArtistCount = 48;

// The recorded 2026 event with a change, for a test of a different response.
export function eventWith(change: (event: Record<string, any>) => void, file = eventFile): RecordedResponse {
  const event = JSON.parse(file) as Record<string, any>;
  change(event);
  return { ...eventResponse, body: JSON.stringify(event) };
}

// The recorded 2027 event with a change.
export function event2027With(change: (event: Record<string, any>) => void): RecordedResponse {
  return { ...eventWith(change, event2027File), headers: event2027Response.headers };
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

// The artist tabs of an event: each tab with tabType MULTIPLE_PERFORMERS.
export function artistTabs(event: Record<string, any>): Record<string, any>[] {
  return (event.theme.tabConfig as Record<string, any>[]).filter((tab) => tab.tabType === "MULTIPLE_PERFORMERS");
}
