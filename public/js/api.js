/** Funzioni comuni a tutte le pagine: richieste al server, messaggi e barra superiore. */

let csrfToken = '';

/**
 * Invia una richiesta JSON al server.
 * @param {string} method
 * @param {string} url
 * @param {object} [body]
 * @returns {Promise<object|null>}
 * @throws {Error} Con un messaggio adatto all'utente.
 */
export async function request(method, url, body) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Il server non risponde. Controlla la connessione alla rete.');
  }
  if (response.status === 401) window.location.assign('/');
  const isJson = response.headers.get('Content-Type')?.includes('application/json');
  const data = isJson ? await response.json() : null;
  if (!response.ok) throw new Error(data?.error ?? 'Si è verificato un errore, riprova.');
  return data;
}

/**
 * Carica la sessione e prepara la barra superiore.
 * @returns {Promise<{nickname: string, csrfToken: string, tableId: string|null}>}
 */
export async function loadSession() {
  const session = await request('GET', '/api/session');
  csrfToken = session.csrfToken;
  const logout = document.getElementById('logout');
  if (logout) {
    document.getElementById('nickname').textContent = session.nickname;
    logout.hidden = false;
    logout.addEventListener(
      'click',
      withMessage(async () => {
        await request('DELETE', '/api/session');
        window.location.assign('/');
      }),
    );
  }
  return session;
}

let messageTimer;

/**
 * Mostra un avviso temporaneo.
 * @param {string} text
 */
export function showMessage(text) {
  const box = document.getElementById('message');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => (box.hidden = true), 5000);
}

/**
 * Avvolge un gestore di eventi mostrando all'utente gli eventuali errori.
 * @param {(event: Event) => Promise<void>} handler
 * @returns {(event: Event) => Promise<void>}
 */
export function withMessage(handler) {
  return async (event) => {
    event?.preventDefault?.();
    try {
      await handler(event);
    } catch (error) {
      showMessage(error.message);
    }
  };
}

/**
 * Crea un elemento HTML; il testo passa da textContent, quindi non può contenere codice.
 * @param {string} tag
 * @param {object} [properties]
 * @param {...(Node|string)} children
 * @returns {HTMLElement}
 */
export function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}
