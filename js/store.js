// Local storage (offline first) plus the queue of changes waiting to be synced.
import { uuid, now, wordKey, searchKey, normalizeWord } from './util.js';

const STORAGE_KEY = 'wortstube.data.v1';

export const FIELDS = [
  'id', 'type', 'level', 'word', 'article', 'plural', 'genitive', 'translation', 'definition', 'example',
  'present', 'preterite', 'perfect', 'preposition', 'comparative', 'superlative', 'note', 'forms',
  'stage', 'articleStreak', 'correct', 'wrong', 'lastPracticed', 'created', 'updated', 'deleted'
];

const DEFAULT_SETTINGS = { record: 0, roundLength: 0, updated: '' };
const SETTINGS_QUEUE_KEY = '__settings';

let state = {
  words: {},
  settings: { ...DEFAULT_SETTINGS },
  queue: {},          // id -> { kind: 'word', word } | { kind: 'settings', settings }
  lastSync: null,
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(reason) { listeners.forEach(fn => { try { fn(reason); } catch (e) { console.error(e); } }); }

export function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { ...state, ...parsed, settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) } };
      repairWords(Object.values(state.words));
    }
  } catch (e) {
    console.error('Could not read local data', e);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Could not save local data', e);
  }
}

/**
 * Fixes words in an old format (e.g. type "Substantiv" from the first sheet) and queues them,
 * so the corrected values are written back to the Google Sheet on the next sync.
 */
function repairWords(words) {
  let repaired = 0;
  const t = now();
  for (const w of words) {
    if (normalizeWord(w)) {
      w.updated = t;
      enqueueWord(w);
      repaired++;
    }
  }
  if (repaired) {
    console.info(`Repaired ${repaired} words`);
    persist();
  }
  return repaired;
}

// ---------- Reading ----------

export function allWords() {
  return Object.values(state.words).filter(w => !w.deleted);
}
export function getWord(id) {
  const w = state.words[id];
  return w && !w.deleted ? w : null;
}
export const settings = () => state.settings;
export const pendingCount = () => Object.keys(state.queue).length;
export const lastSync = () => state.lastSync;
export const getQueue = () => state.queue;

// ---------- Writing ----------

export function blankWord(partial = {}) {
  return {
    id: uuid(), type: 'noun', level: 'B1', word: '', article: '', plural: '', genitive: '',
    translation: '', definition: '', example: '', present: '', preterite: '', perfect: '',
    preposition: '', comparative: '', superlative: '', note: '', forms: null,
    stage: 0, articleStreak: 0, correct: 0, wrong: 0, lastPracticed: '', created: now(), updated: now(), deleted: false,
    ...partial,
  };
}

function enqueueWord(w) {
  state.queue[w.id] = { kind: 'word', word: w };
}

export function saveWord(w) {
  const merged = { ...(state.words[w.id] || {}), ...w, updated: now() };
  if (!merged.created) merged.created = merged.updated;
  state.words[w.id] = merged;
  enqueueWord(merged);
  persist();
  emit('word');
  return merged;
}

export function saveWords(list) {
  const t = now();
  list.forEach(w => {
    const merged = { ...(state.words[w.id] || {}), ...w, updated: t };
    if (!merged.created) merged.created = t;
    state.words[w.id] = merged;
    enqueueWord(merged);
  });
  persist();
  emit('word');
}

/** Soft delete, so other devices learn about it on their next sync. */
export function deleteWord(id) {
  const w = state.words[id];
  if (!w) return;
  w.deleted = true;
  w.updated = now();
  enqueueWord(w);
  persist();
  emit('word');
}

/** Practice results: emits 'progress' so lists do not re-render during practice. */
export function updateProgress(id, patch) {
  const w = state.words[id];
  if (!w) return;
  Object.assign(w, patch, { updated: now() });
  enqueueWord(w);
  persist();
  emit('progress');
}

export function setSetting(key, value) {
  state.settings[key] = value;
  state.settings.updated = now();
  state.queue[SETTINGS_QUEUE_KEY] = { kind: 'settings', settings: { ...state.settings } };
  persist();
  emit('settings');
}

// ---------- Sync ----------

/** After a successful sync: take the server state and drop what was sent, unless it changed meanwhile. */
export function applyServer(rows, serverSettings, sentQueue) {
  for (const [id, op] of Object.entries(sentQueue)) {
    const current = state.queue[id];
    if (!current) continue;
    const sentStamp = op.kind === 'word' ? op.word.updated : op.settings.updated;
    const currentStamp = current.kind === 'word' ? current.word.updated : current.settings.updated;
    if (sentStamp === currentStamp) delete state.queue[id];
  }
  const words = {};
  rows.forEach(r => { words[r.id] = r; });
  const repaired = repairWords(rows);
  // local changes that are still waiting win
  for (const op of Object.values(state.queue)) {
    if (op.kind === 'word') words[op.word.id] = op.word;
  }
  state.words = words;
  if (serverSettings && !state.queue[SETTINGS_QUEUE_KEY]) {
    state.settings = { ...DEFAULT_SETTINGS, ...serverSettings };
  }
  state.lastSync = now();
  persist();
  emit('sync');
  if (repaired) emit('word'); // triggers another sync that writes the repaired words back
}

// ---------- Duplicates and search ----------

/** Existing entries that are the same word. Same spelling with another article (der/die See) is not a duplicate. */
export function findDuplicates(candidate) {
  const key = wordKey(candidate.word);
  if (!key) return [];
  return allWords().filter(w => {
    if (w.id === candidate.id) return false;
    if (wordKey(w.word) !== key) return false;
    if (candidate.type && w.type && candidate.type !== w.type) return false;
    if (candidate.type === 'noun' && candidate.article && w.article && candidate.article !== w.article) return false;
    return true;
  });
}

/** Local matches for the dictionary (German word or translation). */
export function searchLocal(query, limit = 5) {
  const k = searchKey(query);
  if (!k) return [];
  const exact = [], partial = [];
  for (const w of allWords()) {
    const kw = searchKey(w.word), kt = searchKey(w.translation);
    if (kw === k || kt === k || kt.split(/[,;]\s*/).includes(k)) exact.push(w);
    else if (kw.includes(k) || kt.includes(k)) partial.push(w);
  }
  return exact.concat(partial).slice(0, limit);
}

export function resetAll() {
  state = { words: {}, settings: { ...DEFAULT_SETTINGS }, queue: {}, lastSync: null };
  persist();
  emit('sync');
}
