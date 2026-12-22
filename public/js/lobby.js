import { request, loadSession, showMessage, withMessage, element } from './api.js';
import { DIFFICULTY_LABELS, formatChips } from './labels.js';

const REFRESH_MS = 3000;
const STATUS_LABELS = { WAITING: 'In attesa', PLAYING: 'In corso', FINISHED: 'Terminata' };

const tableUrl = (id) => `/table?id=${encodeURIComponent(id)}`;

/** Ultimo elenco mostrato: evita di ricreare i pulsanti mentre l'utente li sta usando. */
let shown = '';

function tableItem(table, isSeated) {
  const join = element('button', {
    type: 'button',
    className: 'button primary',
    textContent: 'Siediti',
    disabled: isSeated || !table.isJoinable,
  });
  join.addEventListener(
    'click',
    withMessage(async () => {
      await request('POST', `/api/tables/${table.id}/join`);
      window.location.assign(tableUrl(table.id));
    }),
  );
  const details = [
    `${table.players.length} su ${table.maxPlayers} posti`,
    `${formatChips(table.initialChips)} fiches`,
    DIFFICULTY_LABELS[table.aiDifficulty] ?? 'Senza CPU',
    STATUS_LABELS[table.status],
  ];
  return element(
    'li',
    { className: 'panel table-item' },
    element(
      'div',
      {},
      element('h3', { textContent: table.name }),
      element('p', { textContent: details.join(' · ') }),
      element('p', { className: 'hint', textContent: table.players.join(', ') }),
    ),
    join,
  );
}

async function refresh() {
  const data = await request('GET', '/api/tables');
  const snapshot = JSON.stringify(data);
  if (snapshot === shown) return;
  shown = snapshot;
  const { tables, currentTableId } = data;
  document
    .getElementById('tables')
    .replaceChildren(...tables.map((t) => tableItem(t, Boolean(currentTableId))));
  document.getElementById('no-tables').hidden = tables.length > 0;
  document.getElementById('current-table').hidden = !currentTableId;
  if (currentTableId) document.getElementById('current-link').href = tableUrl(currentTableId);
}

async function refreshForever() {
  try {
    await refresh();
  } catch (error) {
    showMessage(error.message);
  }
  setTimeout(refreshForever, REFRESH_MS);
}

document.getElementById('create-form').addEventListener(
  'submit',
  withMessage(async (event) => {
    const form = new FormData(event.target);
    const { id } = await request('POST', '/api/tables', {
      name: form.get('name'),
      maxPlayers: Number(form.get('maxPlayers')),
      initialChips: Number(form.get('initialChips')),
      aiDifficulty: form.get('aiDifficulty') || null,
    });
    window.location.assign(tableUrl(id));
  }),
);

withMessage(async () => {
  const { nickname } = await loadSession();
  document.getElementById('name').value = `Tavolo di ${nickname}`;
  await refreshForever();
})();
