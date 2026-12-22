import { request, loadSession, withMessage, element } from './api.js';
import { COMBINATION_LABELS, formatChips } from './labels.js';

const percent = (value) => value.toLocaleString('it-IT', { style: 'percent', maximumFractionDigits: 1 });

async function refresh() {
  const stats = await request('GET', '/api/statistics');
  const rows = [
    ['Partite giocate', formatChips(stats.gamesPlayed)],
    ['Partite vinte', `${formatChips(stats.gamesWon)} (${percent(stats.gameWinRate)})`],
    ['Mani giocate', formatChips(stats.handsPlayed)],
    ['Mani vinte', `${formatChips(stats.handsWon)} (${percent(stats.handWinRate)})`],
    ['Combinazione migliore', COMBINATION_LABELS[stats.bestCombination] ?? 'Nessuna'],
    ['Vincita più alta', `${formatChips(stats.biggestWin)} fiches`],
  ];
  document
    .getElementById('statistics')
    .replaceChildren(
      ...rows.flatMap(([label, value]) => [
        element('dt', { textContent: label }),
        element('dd', { textContent: value }),
      ]),
    );
}

const dialog = document.getElementById('reset-dialog');
document.getElementById('reset').addEventListener('click', () => {
  dialog.returnValue = '';
  dialog.showModal();
});
dialog.addEventListener(
  'close',
  withMessage(async () => {
    if (dialog.returnValue !== 'reset') return;
    await request('DELETE', '/api/statistics');
    await refresh();
  }),
);

withMessage(async () => {
  await loadSession();
  await refresh();
})();
