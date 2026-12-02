import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

// The axe rules for the accessibility checks: WCAG 2.2 AA and the axe best practices.
export const accessibilityTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

// An axe check of the page. Legacy mode runs axe in one pass in the page. The
// default mode opens a different page and sends the results of each frame to it,
// which doubles the time of a check on a large page (the Festival page with 150
// artists). Legacy mode does not check the document in a cross-origin iframe.
// The only such iframe is the Spotify player: Spotify draws its content, so it is
// not in the checks. The checks include the iframe element itself.
export function axe(page: Page): AxeBuilder {
  return new AxeBuilder({ page }).setLegacyMode(true);
}
