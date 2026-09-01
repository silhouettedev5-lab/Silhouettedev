"use strict";

/**
 * Route-scoped "header handoff" scroll behavior for data-heavy management
 * pages (Analysis, Inventory, PR Management, Records, Audit, Clinical
 * Services). App.jsx adds the `header-handoff-shell` marker class to
 * `.react-shell-workspace` only when the current route is one of those six -
 * every other route (Dashboard, Billing, Drafts, Settings, ...) keeps the
 * existing permanently-fixed global header untouched.
 *
 * Mechanism: normally `.react-shell-workspace` is a CSS grid
 * (`88px header row` + `1fr main row`) with `overflow:hidden`, so
 * `.react-shell-main` is the only scroll container and the header - sitting
 * in its own fixed grid row outside that scroller - never moves. For the
 * marked routes we instead let `.react-shell-workspace` itself become the
 * scroll container (header included in normal flow), so the header scrolls
 * away like ordinary content; each route's own toolbar already uses
 * `position: sticky; top: 0` and therefore takes over the top of the
 * viewport once the header has scrolled past it.
 *
 * `.react-shell-main`'s own top padding is moved onto each route's title
 * row (see each module's stylesheet) so there is no padded, non-scrolling
 * wrapper sitting between the scroll container and the sticky toolbar -
 * that is what would otherwise leave a permanent gap under the header once
 * a toolbar is stuck.
 *
 * Gated to `min-width: 900px` per the explicit desktop/tablet-only request -
 * phones keep the simpler always-visible header + independent content
 * scroll, and the bottom mobile nav (a sibling of the workspace) is
 * untouched either way.
 */
function applySilhouetteHeaderHandoffStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-header-handoff-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-header-handoff-styles";
  style.textContent = `
    @media (min-width: 900px) {
      #react-root .react-shell-workspace.header-handoff-shell {
        display: block !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
      }
      #react-root .react-shell-workspace.header-handoff-shell .react-shell-header {
        position: static !important;
      }
      #react-root .react-shell-workspace.header-handoff-shell .react-shell-main {
        overflow: visible !important;
        height: auto !important;
        min-height: calc(100vh - 88px);
        padding-top: 0 !important;
      }
    }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteHeaderHandoffStyles };
