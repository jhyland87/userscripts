import { GM } from 'vite-plugin-monkey/dist/client';
import { SELECTORS } from './config';
import { FREQ_ICONS, STATUS_ICONS } from './icons';
import STYLESHEET from './styles.css?inline';

// The parts of the stylesheet built from TypeScript values: the icon data URIs
// (read by styles.css as custom properties) and the rule that keeps long list
// names clear of the status badge. That rule sizes the name element rather than
// padding Amazon's row wrappers, which would open a gap under the row.
const GENERATED_CSS = `
  :root {
    --wishlist-search-icon-chevron: url("${FREQ_ICONS.chevron}");
    --wishlist-search-icon-added: url("${STATUS_ICONS.added}");
    --wishlist-search-icon-undo: url("${STATUS_ICONS.undo}");
    --wishlist-search-icon-failed: url("${STATUS_ICONS.failed}");
  }
  li.a-dropdown-item:has(.wishlist-add-status) ${SELECTORS.listItemName} {
    display: inline-block;
    box-sizing: border-box;
    max-width: calc(100% - 32px);
  }
`;

/**
 * Hover/focus styling needs real CSS (inline styles can't express pseudo-
 * classes), so the stylesheet is injected once on first use.
 */
let injected = false;

export const injectStylesheet = (): void => {
  if (injected) return;
  injected = true;
  void GM.addStyle(GENERATED_CSS + STYLESHEET);
};
