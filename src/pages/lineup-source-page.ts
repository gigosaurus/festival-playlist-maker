import { html } from "hono/html";
import { clashfinderPageAddress } from "../clashfinder.ts";
import type { AdminFestival } from "../festivals.ts";
import type { LineupSourceSettings } from "../lineup-source.ts";
import type { User } from "../sessions.ts";
import { clashfinderChoices, hasChoices, type ClashfinderSearch } from "./clashfinder-choices.ts";
import { layout } from "./layout.ts";

export interface LineupSourcePageState {
  festival: AdminFestival;
  // The text in the search field. Before the first search, it is the festival name.
  searchText: string;
  // The ID of the chosen Clashfinder page.
  chosen: string;
  search?: ClashfinderSearch;
  // The problem of the field "page" after "Change the lineup source".
  problem?: string;
  // Only a Download, Slam Dunk or Bloodstock festival has this choice.
  festivalApp?: FestivalAppChoice;
}

// The festival app that the admin can choose. available: false for the Download
// app when the .env file has no DOWNLOAD_APP_KEY. The other apps need no setting.
export type FestivalAppChoice = { source: "download-app" | "slam-dunk-app" | "bloodstock-app"; available: boolean };

const appNames: Record<FestivalAppChoice["source"], string> = {
  "download-app": "Download app",
  "slam-dunk-app": "Slam Dunk app",
  "bloodstock-app": "Bloodstock app",
};

// The lineup source of a festival, with a link to the Clashfinder page.
// Manage festivals and Change the lineup source show it.
export function lineupSourceText(source: LineupSourceSettings) {
  if (source.source !== "clashfinder") return appNames[source.source];
  return html`Clashfinder: <a href="${clashfinderPageAddress(source.page)}" data-external-text>${source.pageName}</a>`;
}

// The admin changes the lineup source (user story 50): a different Clashfinder
// page, or the festival app for a Download, Slam Dunk or Bloodstock festival (ADR-0004).
export function lineupSourcePage(user: User, { festival, searchText, chosen, search, problem, festivalApp }: LineupSourcePageState) {
  const title = `${festival.name} ${festival.year}`;
  const source = festival.lineupSource;
  const hasResults = hasChoices(search);
  const address = `/admin/festivals/${festival.id}/lineup-source`;
  return layout({
    title: `${problem ? "Error: " : ""}Change the lineup source of ${title}`,
    description: "Choose a different lineup source for a festival: a Clashfinder page or the festival app.",
    user,
    body: html`
      <p class="back-link"><a href="/admin/festivals">Manage festivals</a></p>
      <h1>Change the lineup source of <span data-external-text>${title}</span></h1>
      ${problem ? errorSummary(problem) : ""}
      <dl class="facts">
        <div>
          <dt>Lineup source now</dt>
          <dd>${lineupSourceText(source)}</dd>
        </div>
      </dl>
      ${festivalApp ? festivalAppChoice(address, source, festivalApp) : ""}
      <form class="festival-form" method="post" action="${address}" novalidate>
        <section class="lineup-source" aria-labelledby="lineup-source-heading">
          <h2 id="lineup-source-heading">New lineup source: Clashfinder</h2>
          <div class="field">
            <label class="label" for="search">Name or address of the Clashfinder page</label>
            <p class="hint" id="search-hint">
              The search also shows pages with a different name that start on the festival dates.
            </p>
            <div class="search-row">
              <input class="input" id="search" name="search" type="search" value="${searchText}" aria-describedby="search-hint" autocomplete="off">
              <button class="${hasResults ? "button-secondary" : "button"}" type="submit" formmethod="get" formaction="${address}" formnovalidate>
                Search Clashfinder
              </button>
            </div>
          </div>
          ${search ? clashfinderChoices(search, chosen, problem) : ""}
        </section>
        ${hasResults ? html`<button class="button" type="submit">Change the lineup source</button>` : ""}
      </form>
    `,
  });
}

// The festival app is the preferred lineup source (ADR-0004), so it is first.
function festivalAppChoice(address: string, source: LineupSourceSettings, app: FestivalAppChoice) {
  const name = appNames[app.source];
  const current = source.source === app.source;
  return html`
    <section class="lineup-source" aria-labelledby="festival-app-heading">
      <h2 id="festival-app-heading">${current ? name : `New lineup source: ${name}`}</h2>
      ${app.available
        ? html`<form method="post" action="${address}">
            <input type="hidden" name="source" value="${app.source}">
            <button class="${current ? "button-secondary" : "button"}" type="submit">
              ${current ? `Get the lineup from the ${name} again` : `Change the lineup source to the ${name}`}
            </button>
          </form>`
        : html`<p>Set <code>DOWNLOAD_APP_KEY</code> in the .env file to use the Download app. The README tells you how to get the value.</p>`}
    </section>
  `;
}

function errorSummary(problem: string) {
  return html`
    <section class="notice error-summary" aria-labelledby="error-summary-heading" tabindex="-1" data-error-summary>
      <h2 id="error-summary-heading">Correct the problem to change the lineup source</h2>
      <ul>
        <li><a href="#page-choices">${problem}</a></li>
      </ul>
    </section>
    <script>document.querySelector("[data-error-summary]").focus();</script>
  `;
}
