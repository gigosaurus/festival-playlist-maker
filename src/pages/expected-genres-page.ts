import { html } from "hono/html";
import type { AdminFestival } from "../festivals.ts";
import type { User } from "../sessions.ts";
import { count } from "./format.ts";
import { layout } from "./layout.ts";

// The page that opened the form. After the save, the browser goes back to it.
export type ExpectedGenresOrigin = "festivals" | "artist-matches";

export function isExpectedGenresOrigin(value: unknown): value is ExpectedGenresOrigin {
  return value === "festivals" || value === "artist-matches";
}

export interface ExpectedGenresPageState {
  festival: AdminFestival;
  from: ExpectedGenresOrigin;
  // The text in the field. Before a save, it is the current genres.
  text: string;
  problem?: string;
}

// The admin changes the expected genres after the festival is added (#31),
// usually because of the genre warnings on Admin: artist matches.
export function expectedGenresPage(user: User, { festival, from, text, problem }: ExpectedGenresPageState) {
  const title = `${festival.name} ${festival.year}`;
  const address = `/admin/festivals/${festival.id}/expected-genres`;
  const describedBy = ["expectedGenres-hint", problem ? "expectedGenres-problem" : ""].filter(Boolean).join(" ");
  return layout({
    title: `${problem ? "Error: " : ""}Change the expected genres of ${title}`,
    description: "Change the genres that the admin expects at a festival.",
    user,
    body: html`
      <p class="back-link">${backLink(festival, from)}</p>
      <h1>Change the expected genres of <span data-external-text>${title}</span></h1>
      ${problem ? errorSummary(problem) : ""}
      <form class="festival-form" method="post" action="${address}" novalidate>
        <input type="hidden" name="from" value="${from}">
        <div class="field${problem ? " field-with-problem" : ""}">
          <label class="label" for="expectedGenres">Expected genres</label>
          <p class="hint" id="expectedGenres-hint">Separate the genres with commas, for example: metal, hard rock, metalcore.</p>
          ${problem ? html`<p class="field-problem" id="expectedGenres-problem">${problem}</p>` : ""}
          <input class="input" id="expectedGenres" name="expectedGenres" type="text" value="${text}" autocomplete="off"
            aria-describedby="${describedBy}" ${problem ? html`aria-invalid="true"` : ""}>
        </div>
        <button class="button" type="submit">Change the expected genres</button>
      </form>
    `,
  });
}

function backLink(festival: AdminFestival, from: ExpectedGenresOrigin) {
  if (from === "festivals") return html`<a href="/admin/festivals">Manage festivals</a>`;
  return html`<a href="/admin/festivals/${festival.id}/artist-matches">Artist matches for <span
    data-external-text>${festival.name} ${festival.year}</span></a>`;
}

// The confirmation after a change, on the page that opened the form (CP-03).
// warnings: the number of matches that still have a genre warning, with the new genres.
export function genresChangedNotice(festival: AdminFestival, warnings: number) {
  const warningText =
    warnings === 0 ? "None of the matches has a genre warning." : `${count(warnings, "match has", "matches have")} a genre warning.`;
  return html`
    <section class="notice notice-success" aria-labelledby="genres-changed-heading">
      <h2 id="genres-changed-heading">Changed the expected genres of <span data-external-text>${festival.name} ${festival.year}</span></h2>
      <p>New expected genres: <span data-external-text>${festival.expectedGenres.join(", ")}</span>. ${warningText}</p>
    </section>
  `;
}

function errorSummary(problem: string) {
  return html`
    <section class="notice error-summary" aria-labelledby="error-summary-heading" tabindex="-1" data-error-summary>
      <h2 id="error-summary-heading">Correct the problem to change the expected genres</h2>
      <ul>
        <li><a href="#expectedGenres">${problem}</a></li>
      </ul>
    </section>
    <script>document.querySelector("[data-error-summary]").focus();</script>
  `;
}
