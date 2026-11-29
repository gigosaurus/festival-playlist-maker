import { readFileSync } from "node:fs";
import { join } from "node:path";
import { downloadAppArtistsUrl, downloadAppEditionUrl, downloadAppStagesUrl } from "../../src/download-app.ts";
import type { RecordedResponse } from "./fake-http-client.ts";

// Recorded Download app responses. test/fixtures/download-app/README.md tells how
// they were recorded.
const fixtures = join(import.meta.dirname, "..", "fixtures", "download-app");

function file(name: string): string {
  return readFileSync(join(fixtures, name), "utf8");
}

function response(body: string): RecordedResponse {
  return { headers: { "content-type": "application/json" }, body };
}

export const editionResponse = response(file("edition.json"));
export const stagesResponse = response(file("stages.json"));
export const artistsPage1Response = response(file("artists-1.json"));
export const artistsPage2Response = response(file("artists-2.json"));

// The _links.next address of artists-1.json.
export const artistsPage2Url = (JSON.parse(file("artists-1.json")) as { _links: { next: string } })._links.next;

// On 19 November 2026, the two pages had 101 published artists.
export const publishedArtistCount = 101;

// Each request and response of one lineup, in the order of the requests.
export const recordedLineup: [url: string, response: RecordedResponse][] = [
  [downloadAppEditionUrl, editionResponse],
  [downloadAppStagesUrl, stagesResponse],
  [downloadAppArtistsUrl, artistsPage1Response],
  [artistsPage2Url, artistsPage2Response],
];

// The recorded responses have no performance, because the festival did not
// publish the timetable before 19 November 2026. This gives the first page of
// artists with performances for "High Vis", made from the fields of the
// Performance class of the app. The format of the times is the format of the
// other times in the API. Record the responses again when the app shows the
// timetable, and replace this.
export function artistsPage1WithPerformances(performances: Record<string, unknown>[]): RecordedResponse {
  const body = JSON.parse(file("artists-1.json")) as { data: Record<string, unknown>[] };
  const artist = body.data.find((each) => each.name === "High Vis")!;
  artist.performances = performances.map((performance, index) => ({
    id: 900_000 + index,
    artist_id: artist.id,
    is_placeholder: false,
    hide_start_time: false,
    hide_end_time: false,
    deleted_at: null,
    ...performance,
  }));
  return response(JSON.stringify(body));
}

// The IDs in edition.json and stages.json.
export const dayIds = { wednesday: 4492, thursday: 4493, friday: 4494, saturday: 4495 };
export const stageIds = { apex: 14009, opus: 14010, avalanche: 14011 };
