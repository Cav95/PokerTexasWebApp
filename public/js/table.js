import { request, loadSession, showMessage, withMessage, element } from './api.js';
import {
  ACTION_LABELS,
  COMBINATION_LABELS,
  DIFFICULTY_LABELS,
  PHASE_LABELS,
  cardLabel,
  formatChips,
} from './labels.js';

const COMMUNITY_SIZE = 5;
/** Posizioni in senso orario a partire dal proprio posto, secondo il numero di posti. */
const POSITIONS = {
  2: ['bottom', 'top'],
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
};

const byId = (id) => document.getElementById(id);
const tableId = new URLSearchParams(window.location.search).get('id') ?? '';
const tableApi = `/api/tables/${encodeURIComponent(tableId)}`;
const actionButtons = [...document.querySelectorAll('[data-action]')];

let state = null;
let deadline = null;
let turnDuration = 1;
let raiseTurnId = null;

/**
 * Immagine di una carta, o del dorso se il codice manca.
 * @param {string|null} code
 * @param {string[]} [highlighted] Carte che formano la mano vincente.
 */
function cardImage(code, highlighted = []) {
  return element('img', {
    className: highlighted.includes(code) ? 'card winning' : 'card',
    src: `/img/cards/${code ?? 'BACK'}.jpg`,
    alt: code ? cardLabel(code) : 'Carta coperta',
    width: 225,
    height: 319,
  });
}

function playerStatus(player) {
  if (player.hasLeft) return 'Ha lasciato il tavolo';
  if (
    state.status !== 'WAITING' &&
    player.chips === 0 &&
    (!player.isInHand || player.hasFolded || state.hand.result)
  ) {
    return 'Eliminato';
  }
  if (!player.isConnected) return 'Scollegato';
  return ACTION_LABELS[player.lastAction] ?? '';
}

function playerPanel(player, position, winningCards) {
  const won = state.hand?.result?.winners.find((w) => w.id === player.id);
  const classes = ['player', position];
  if (player.isTurn) classes.push('turn');
  if (won) classes.push('winner');
  if (player.hasFolded || player.hasLeft || (state.hand && !player.isInHand)) classes.push('out');

  const cards = element('div', { className: 'cards' });
  if (player.isInHand && !(player.hasFolded && !player.cards)) {
    cards.append(...(player.cards ?? [null, null]).map((code) => cardImage(code, winningCards)));
  } else {
    cards.append(
      element('img', { className: 'avatar', src: '/img/hat.png', alt: '', width: 100, height: 100 }),
    );
  }

  const name = element('p', { className: 'name' }, player.nickname);
  if (player.id === state.youId) name.append(' (tu)');
  if (player.role) {
    const title = player.role === 'SB' ? 'Piccolo buio' : 'Grande buio';
    name.append(element('abbr', { className: 'role', title, textContent: player.role }));
  }
  const panel = element(
    'section',
    { className: classes.join(' '), ariaLabel: player.nickname },
    cards,
    name,
    element('p', { className: 'chips', textContent: `${formatChips(player.chips)} fiches` }),
    element('p', { className: 'last-action', textContent: playerStatus(player) }),
  );
  if (won) panel.append(element('p', { className: 'bet', textContent: `+${formatChips(won.amount)}` }));
  else if (player.bet > 0 && !state.hand.result) {
    panel.append(element('p', { className: 'bet', textContent: `Punta ${formatChips(player.bet)}` }));
  }
  return panel;
}

function emptySeat(position) {
  const text = state.aiDifficulty ? 'Posto libero: giocherà la CPU' : 'Posto libero';
  return element('section', { className: `player empty-seat ${position}`, textContent: text });
}

function renderPlayers(winningCards) {
  const felt = byId('felt');
  felt.querySelectorAll('.player').forEach((node) => node.remove());
  const seats = state.status === 'WAITING' ? state.maxPlayers : state.players.length;
  const you = state.players.findIndex((p) => p.id === state.youId);
  POSITIONS[seats].forEach((position, offset) => {
    const player = state.players[(you + offset) % seats];
    felt.append(player ? playerPanel(player, position, winningCards) : emptySeat(position));
  });
}

function resultText({ winners, isShowdown }) {
  return winners
    .map(({ nickname, amount, combination }) => {
      const reason = isShowdown ? ` con ${COMBINATION_LABELS[combination].toLowerCase()}` : '';
      return `${nickname} vince ${formatChips(amount)} fiches${reason}`;
    })
    .join('. ');
}

function statusText() {
  const { status, hand, players } = state;
  if (status === 'WAITING') {
    if (!state.isHost) return 'In attesa che inizi la partita';
    if (players.length < 2 && !state.aiDifficulty) return 'In attesa di altri giocatori';
    return 'Puoi iniziare quando siete pronti';
  }
  if (status === 'FINISHED') return `${state.winnerName} vince la partita!`;
  if (hand.result) return resultText(hand.result);
  return `Mano ${hand.number} · ${PHASE_LABELS[hand.phase]}`;
}

function turnText() {
  const { status, hand, players, actions } = state;
  if (status !== 'PLAYING') return '';
  const you = players.find((p) => p.id === state.youId);
  if (!you.isInHand) return 'Sei stato eliminato: puoi restare a guardare';
  const combination = hand.yourCombination ? `Hai: ${COMBINATION_LABELS[hand.yourCombination]}` : '';
  if (actions) return `Tocca a te. ${combination}`;
  const current = players.find((p) => p.isTurn);
  const turn = current ? `Tocca a ${current.nickname}. ` : '';
  return turn + combination;
}

function renderControls() {
  const { actions, turnId } = state;
  const enabled = {
    FOLD: Boolean(actions),
    CHECK: Boolean(actions?.canCheck),
    CALL: Boolean(actions && actions.toCall > 0),
    ALL_IN: Boolean(actions?.canAllIn),
  };
  for (const button of actionButtons) button.disabled = !enabled[button.dataset.action];
  byId('call').textContent = actions?.toCall ? `Vedi ${formatChips(actions.toCall)}` : 'Vedi';

  const input = byId('raise-to');
  const canRaise = Boolean(actions?.canRaise);
  input.disabled = !canRaise;
  byId('raise').disabled = !canRaise;
  if (canRaise && raiseTurnId !== turnId) {
    // Il valore si imposta solo a inizio turno, per non cancellare ciò che l'utente sta scrivendo
    raiseTurnId = turnId;
    input.min = actions.minRaiseTo;
    input.max = actions.maxRaiseTo;
    input.value = actions.minRaiseTo;
  }
  if (!canRaise) input.value = '';
}

function render() {
  const { hand, status } = state;
  const winningCards = hand?.result?.isShowdown ? hand.result.winners.flatMap((w) => w.cards) : [];
  document.title = state.actions ? '● Tocca a te · Poker' : `${state.name} · Poker`;
  byId('table-name').textContent = state.name;
  byId('table-info').textContent = [
    `Puntata minima ${formatChips(state.minBet)}`,
    DIFFICULTY_LABELS[state.aiDifficulty] ?? 'Senza CPU',
  ].join(' · ');
  byId('status').textContent = statusText();
  byId('turn-info').textContent = turnText();
  byId('pot').hidden = !hand;
  byId('pot-value').textContent = formatChips(hand?.pot ?? 0);
  byId('community').replaceChildren(
    ...(hand
      ? Array.from({ length: COMMUNITY_SIZE }, (_, i) =>
          cardImage(hand.communityCards[i] ?? null, winningCards),
        )
      : []),
  );
  byId('start').hidden = !(status === 'WAITING' && state.isHost);
  byId('start').disabled = state.players.length < 2 && !state.aiDifficulty;
  byId('rematch').hidden = !(status === 'FINISHED' && state.isHost);
  renderPlayers(winningCards);
  renderControls();
}

function updateTimer() {
  const timer = byId('timer');
  timer.hidden = deadline === null;
  if (deadline !== null) timer.value = Math.max(0, deadline - performance.now()) / turnDuration;
}

function receive(newState) {
  const isNewTurn = newState.turnId !== state?.turnId;
  state = newState;
  const remaining = newState.turnRemainingMs;
  if (isNewTurn && remaining !== null) turnDuration = Math.max(1, remaining);
  deadline = remaining === null ? null : performance.now() + remaining;
  render();
  updateTimer();
}

function connect() {
  const events = new EventSource(`${tableApi}/events`);
  events.addEventListener('message', (event) => receive(JSON.parse(event.data)));
  events.addEventListener('closed', () => {
    events.close();
    window.location.assign('/lobby');
  });
  events.addEventListener(
    'error',
    withMessage(async () => {
      showMessage('Connessione persa, nuovo tentativo in corso…');
      // Il browser riprova da solo, tranne quando il server ha rifiutato la richiesta
      if (events.readyState !== EventSource.CLOSED) return;
      const session = await request('GET', '/api/session');
      if (session.tableId === tableId) setTimeout(connect, 3000);
      else window.location.assign('/lobby');
    }),
  );
}

async function act(action, raiseTo) {
  const { turnId } = state;
  for (const control of [...actionButtons, byId('raise')]) control.disabled = true;
  try {
    await request('POST', `${tableApi}/actions`, { action, raiseTo, turnId });
  } catch (error) {
    renderControls();
    throw error;
  }
}

for (const button of actionButtons) {
  button.addEventListener(
    'click',
    withMessage(() => act(button.dataset.action)),
  );
}
byId('raise-form').addEventListener(
  'submit',
  withMessage(() => act('RAISE', byId('raise-to').valueAsNumber)),
);
for (const command of ['start', 'rematch']) {
  byId(command).addEventListener(
    'click',
    withMessage(() => request('POST', `${tableApi}/${command}`)),
  );
}

const leaveDialog = byId('leave-dialog');
const leave = withMessage(async () => {
  await request('POST', `${tableApi}/leave`);
  window.location.assign('/lobby');
});
byId('leave').addEventListener('click', () => {
  const you = state?.players.find((p) => p.id === state.youId);
  if (state?.status === 'PLAYING' && you.isInHand) {
    leaveDialog.returnValue = '';
    leaveDialog.showModal();
  } else leave();
});
leaveDialog.addEventListener('close', () => {
  if (leaveDialog.returnValue === 'leave') leave();
});

setInterval(updateTimer, 200);
withMessage(async () => {
  const session = await loadSession();
  if (session.tableId === tableId) connect();
  else window.location.assign('/lobby');
})();
