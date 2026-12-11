import { configureLog, log } from '@userscripts/lib/log';
import { migrateLegacyStorage } from '@userscripts/lib/storage';
import { STORAGE_KEYS } from './config';
import { installDebugControls } from './debug';
import { isDebugEnabled, loadDebugState } from './debug-state';
import { installClearHistoryHelper, loadFrequencyState } from './frequencies';
import { installFrequentHelper, installFrequentMenu } from './frequent-section';
import { loadFrequentState } from './frequent-state';
import { installMultiAddHelper, loadMultiAddState } from './multi-add-state';
import { startObserver } from './observer';
import { loadRegexState } from './regex-state';
import { loadListIndex } from './wishlist-index';

/**
 * Amazon Wishlist Search — entry point.
 *
 * Adds a search input (and an optional "Previously selected" group) to the
 * "Add to List" wishlist popover on Amazon product pages, and adds items to
 * lists in place so the popover stays open.
 *
 * Stored settings are loaded before the observer starts, so the first popover
 * already reflects them.
 */
// Prefix every line and gate debug output on the runtime debug flag.
configureLog({ scopes: ['Amazon Wishlist Search'], isDebugEnabled });

const main = async (): Promise<void> => {
  await migrateLegacyStorage(Object.values(STORAGE_KEYS));
  await Promise.all([
    loadDebugState(),
    loadRegexState(),
    loadFrequentState(),
    loadMultiAddState(),
    loadFrequencyState(),
    loadListIndex(),
  ]);
  installDebugControls();
  log.debug('loaded userscript');
  installClearHistoryHelper();
  installFrequentHelper();
  installFrequentMenu();
  installMultiAddHelper();
  startObserver();
};

void main();
