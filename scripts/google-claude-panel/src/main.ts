import { configureLog } from '@userscripts/lib/log';
import { GM } from 'vite-plugin-monkey/dist/client';
import { getAnswer } from './answer';
import { addShowMore, createPanel, mountPanel, showAnswer, showError } from './panel';
import PANEL_CSS from './panel.css?inline';
import { getRedirectUrl, getSearchQuery, isQuestion } from './search';
import { loadSettings, registerMenu } from './settings';

configureLog({ scopes: ['Google Claude Panel'] });

/**
 * Ask Claude about the search and show the answer above Google's results.
 * The request starts at once, in parallel with the page load. Unless "answer every
 * search" is on, queries that aren't questions get no panel and no request.
 * @param query - The search query.
 * @returns Resolves once the panel shows an answer or an error.
 */
async function showPanel(query: string): Promise<void> {
  const settings = await loadSettings();
  void registerMenu(settings);
  if (!settings.answerAll && !isQuestion(query)) return;
  void GM.addStyle(PANEL_CSS);

  const panel = createPanel(query);
  const mounted = mountPanel(panel);
  try {
    showAnswer(panel, await getAnswer(query, settings));
  } catch (error) {
    showError(panel, error, settings);
    return;
  }
  if (await mounted) addShowMore(panel);
}

/**
 * Google → Claude answer panel — entry point.
 *
 * Sends a plain search to the "Web" tab (`udm=14`, no AI Overview), and on
 * that tab adds the Claude panel.
 */
function main(): void {
  const redirectUrl = getRedirectUrl(location.href);
  if (redirectUrl) {
    location.replace(redirectUrl);
    return;
  }
  const query = getSearchQuery(location.href);
  if (query) void showPanel(query);
}

main();
