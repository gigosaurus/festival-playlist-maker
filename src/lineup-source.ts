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

export type LineupResult = { outcome: "got"; lineup: Lineup } | { outcome: "failed"; cause: string };

// The lineup sources: Clashfinder, and the API of the Download app (ADR-0004).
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

export type LineupSourceSettings = ClashfinderSettings | DownloadAppSettings;

export interface LineupSource {
  getLineup(settings: LineupSourceSettings): Promise<LineupResult>;
}

// One lineup source that sends each request to the source in the settings.
export function combineLineupSources(sources: {
  clashfinder: { getLineup(settings: ClashfinderSettings): Promise<LineupResult> };
  downloadApp: { getLineup(settings: DownloadAppSettings): Promise<LineupResult> };
}): LineupSource {
  return {
    getLineup: (settings) =>
      settings.source === "download-app" ? sources.downloadApp.getLineup(settings) : sources.clashfinder.getLineup(settings),
  };
}

// The name of the lineup source in a sentence, for example "Got 10 lineup names from Clashfinder."
export function lineupSourceName(settings: LineupSourceSettings): string {
  return settings.source === "download-app" ? "the Download app" : "Clashfinder";
}
