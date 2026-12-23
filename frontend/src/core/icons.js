// Small inline icons (SVG), so no icon font is needed.
import { t } from './i18n.js';

export const ICON_CHART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18"/><path d="M5 15l4-5 4 3 6-7"/></svg>';

/** Button that opens the history (chart dialog) of a value. */
export const chartButton = (chartIds, label) =>
  `<button type="button" class="icon-btn tile__chart" data-charts="${chartIds}" aria-label="${t('common.show_history', { label })}" title="${t('common.history')}">${ICON_CHART}</button>`;
