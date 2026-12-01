// A lineup source gives the lineup of one festival. Each festival stores the
// name of its lineup source and the settings for it.

// One appearance of a name on the lineup. A source gives the day, the stage and
// the set times only when it has them. Version 1 stores them for version 2.
export interface LineupEntry {
  name: string;
  // The festival day, as an ISO date.
  day?: string;
  stage?: string;
  // Local times at the festival, as "YYYY-MM-DDTHH:MM".
  start?: string;
  end?: string;
}

export interface Lineup {
  // A name can have more than one entry, for example one for each day.
  entries: LineupEntry[];
  // The IANA timezone of the local times, when the source gives it.
  timezone?: string;
}

// version: a value that identifies this lineup at the source, for example an ETag.
// "unchanged": the source tells that the lineup is the same as the stored version.
export type LineupResult =
  | { outcome: "got"; lineup: Lineup; version?: string }
  | { outcome: "unchanged" }
  | { outcome: "failed"; cause: string };

// The data of the festival that a lineup source can use.
export interface LineupRequest {
  // The name and the year of the festival. A source that gives the lineup of a
  // different festival or a different year fails.
  name: string;
  year: number;
  // The version of the stored lineup, when it came from this source.
  version?: string;
}

// The lineup sources: Clashfinder, and the APIs of the Download app, the Slam Dunk app
// and the Bloodstock app (ADR-0004).
// Clashfinder is the fallback for each festival.
export interface ClashfinderSettings {
  source: "clashfinder";
  // The ID of the Clashfinder page: the text after "clashfinder.com/s/".
  page: string;
  // The name of the page when the admin chose it.
  pageName: string;
}

// The Download app API (docs/lineup-sources/download-app.md). The festival and
// edition identifiers are string resources of the app, so they are in
// download-app.ts and not in the settings of the festival.
export interface DownloadAppSettings {
  source: "download-app";
}

// The Slam Dunk app API (docs/lineup-sources/slam-dunk-app.md). The event
// identifier is a string resource of the app, so it is in slam-dunk-app.ts.
export interface SlamDunkAppSettings {
  source: "slam-dunk-app";
}

// The Bloodstock app API (docs/lineup-sources/bloodstock-app.md). The request has
// no parameters, so the settings have no values.
export interface BloodstockAppSettings {
  source: "bloodstock-app";
}

export type LineupSourceSettings = ClashfinderSettings | DownloadAppSettings | SlamDunkAppSettings | BloodstockAppSettings;

export interface LineupSource {
  getLineup(settings: LineupSourceSettings, request: LineupRequest): Promise<LineupResult>;
}

// One lineup source that sends each request to the source in the settings.
export function combineLineupSources(sources: {
  clashfinder: { getLineup(settings: ClashfinderSettings): Promise<LineupResult> };
  downloadApp: { getLineup(settings: DownloadAppSettings): Promise<LineupResult> };
  slamDunkApp: { getLineup(settings: SlamDunkAppSettings, request: LineupRequest): Promise<LineupResult> };
  bloodstockApp: { getLineup(settings: BloodstockAppSettings, request: LineupRequest): Promise<LineupResult> };
}): LineupSource {
  return {
    getLineup(settings, request) {
      if (settings.source === "download-app") return sources.downloadApp.getLineup(settings);
      if (settings.source === "slam-dunk-app") return sources.slamDunkApp.getLineup(settings, request);
      if (settings.source === "bloodstock-app") return sources.bloodstockApp.getLineup(settings, request);
      return sources.clashfinder.getLineup(settings);
    },
  };
}

// The name of the lineup source in a sentence, for example "Got 10 lineup names from Clashfinder."
export function lineupSourceName(settings: LineupSourceSettings): string {
  if (settings.source === "download-app") return "the Download app";
  if (settings.source === "slam-dunk-app") return "the Slam Dunk app";
  if (settings.source === "bloodstock-app") return "the Bloodstock app";
  return "Clashfinder";
}
