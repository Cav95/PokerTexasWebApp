'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'));

/**
 * Accesso a una collezione del database documentale JSON.
 * Unica classe di accesso ai dati, da riutilizzare in tutti i model (principio DRY).
 * - Un file JSON per collezione, solo dentro DATA_DIR.
 * - Scritture atomiche (file temporaneo + rename).
 * - Scritture serializzate per evitare perdita di dati con accessi concorrenti.
 */
class JsonRepository {
  /**
   * @param {string} collectionName Nome della collezione (solo lettere, numeri, '_' e '-').
   *   Deve essere una costante del codice, mai un input dell'utente.
   */
  constructor(collectionName) {
    if (!/^[a-zA-Z0-9_-]+$/.test(collectionName)) {
      throw new Error(`Nome collezione non valido: ${collectionName}`);
    }
    this.filePath = path.join(DATA_DIR, `${collectionName}.json`);
    /** Coda delle scritture: ogni operazione attende la precedente. */
    this.queue = Promise.resolve();
  }

  /**
   * Legge tutti i documenti; se il file non esiste restituisce una lista vuota.
   * @returns {Promise<object[]>}
   */
  async findAll() {
    try {
      const content = await fs.readFile(this.filePath, 'utf8');
      return JSON.parse(content);
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
  }

  /**
   * Cerca un documento per id.
   * @param {string} id
   * @returns {Promise<object|null>}
   */
  async findById(id) {
    const items = await this.findAll();
    return items.find((item) => item.id === id) ?? null;
  }

  /**
   * Inserisce un nuovo documento assegnando id, createdAt e updatedAt.
   * @param {object} data Dati già validati dal model.
   * @returns {Promise<object>} Il documento creato.
   */
  async create(data) {
    return this.#mutate((items) => {
      const now = new Date().toISOString();
      const doc = { ...data, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
      items.push(doc);
      return doc;
    });
  }

  /**
   * Aggiorna un documento esistente (id e createdAt non sono modificabili).
   * @param {string} id
   * @param {object} changes Campi già validati dal model.
   * @returns {Promise<object|null>} Il documento aggiornato, o null se non esiste.
   */
  async update(id, changes) {
    return this.#mutate((items) => {
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) return null;
      const { id: _id, createdAt: _c, ...safeChanges } = changes;
      items[index] = { ...items[index], ...safeChanges, updatedAt: new Date().toISOString() };
      return items[index];
    });
  }

  /**
   * Cerca un documento e lo aggiorna, o lo crea se manca, in un'unica operazione in coda:
   * con lettura e scrittura separate due richieste simultanee si sovrascriverebbero.
   * @param {(item: object) => boolean} matches
   * @param {(current: object|null) => object} build Restituisce i campi (già validati) da salvare.
   * @returns {Promise<object>} Il documento salvato.
   */
  async upsert(matches, build) {
    return this.#mutate((items) => {
      const now = new Date().toISOString();
      const index = items.findIndex(matches);
      const current = index === -1 ? null : items[index];
      const doc = {
        ...current,
        ...build(current),
        id: current?.id ?? crypto.randomUUID(),
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      if (current) items[index] = doc;
      else items.push(doc);
      return doc;
    });
  }

  /**
   * Elimina un documento.
   * @param {string} id
   * @returns {Promise<boolean>} true se il documento è stato eliminato.
   */
  async delete(id) {
    return this.#mutate((items) => {
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) return false;
      items.splice(index, 1);
      return true;
    });
  }

  /**
   * Esegue una modifica in coda: legge, applica la funzione e salva in modo atomico.
   * @template T
   * @param {(items: object[]) => T} fn
   * @returns {Promise<T>}
   */
  #mutate(fn) {
    const run = this.queue.then(async () => {
      const items = await this.findAll();
      const result = fn(items);
      await this.#writeAtomic(items);
      return result;
    });
    // La coda prosegue anche se questa operazione fallisce
    this.queue = run.catch(() => {});
    return run;
  }

  /**
   * Scrive su un file temporaneo e lo rinomina, per non lasciare file corrotti.
   * @param {object[]} items
   */
  async #writeAtomic(items) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(items, null, 2), 'utf8');
    await fs.rename(tmpPath, this.filePath);
  }
}

module.exports = JsonRepository;
