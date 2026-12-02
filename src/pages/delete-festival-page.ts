import { html } from "hono/html";
import type { AdminFestival } from "../festivals.ts";
import type { User } from "../sessions.ts";
import { count } from "./format.ts";
import { layout } from "./layout.ts";

export interface DeleteFestivalPageState {
  festival: AdminFestival;
  // The number of users that made a playlist for the festival.
  playlists: number;
}

// The admin deletes a festival, for example after an incorrect name. A deletion
// cannot be undone, so the page states the consequences before the action.
export function deleteFestivalPage(user: User, { festival, playlists }: DeleteFestivalPageState) {
  const title = `${festival.name} ${festival.year}`;
  return layout({
    title: `Delete ${title}`,
    description: "Delete a festival and its lineup.",
    user,
    body: html`
      <p class="back-link"><a href="/admin/festivals">Manage festivals</a></p>
      <h1>Delete <span data-external-text>${title}</span></h1>
      <div class="delete-consequences">
        <p>The application deletes the festival, its lineup and its expected genres. You cannot undo this.</p>
        <p>The artist matches stay. When you add the festival again, the same lineup names get the same matches.</p>
        ${festival.published ? publishedConsequences(playlists) : ""}
      </div>
      <form method="post" action="/admin/festivals/${festival.id}/delete">
        <button class="button" type="submit">Delete the festival</button>
      </form>
    `,
  });
}

// Users see a published festival, so a deletion also changes what they have.
function publishedConsequences(playlists: number) {
  return html`
    <p>
      The festival is published. Users cannot see it after you delete it, and their interest levels for it are deleted.
      ${playlists > 0
        ? `${count(playlists, "user has", "users have")} a playlist for it. The playlists stay in Spotify, but the application cannot update them.`
        : ""}
    </p>
  `;
}

// The confirmation on Manage festivals after the deletion (CP-03). The festival
// is not in the database, so the page gets its name and year from the address.
export function festivalDeletedNotice(title: string) {
  return html`
    <section class="notice notice-success" aria-labelledby="last-action-heading">
      <h2 id="last-action-heading">Deleted <span data-external-text>${title}</span></h2>
    </section>
  `;
}
