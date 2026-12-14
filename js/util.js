// Small helpers used everywhere.

/** Internal word types; UI labels are German. */
export const TYPES = ['noun', 'verb', 'adjective', 'adverb', 'other'];
export const TYPE_LABEL = { noun: 'Substantiv', verb: 'Verb', adjective: 'Adjektiv', adverb: 'Adverb', other: 'Andere' };
export const TYPE_LABEL_PLURAL = { noun: 'Substantive', verb: 'Verben', adjective: 'Adjektive', adverb: 'Adverbien', other: 'Andere' };
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const ARTICLES = ['der', 'die', 'das'];
export const MAX_STAGE = 5;

// Type names that may come from older sheets or imports (German or English) → internal type.
const TYPE_ALIASES = {
  noun: 'noun', substantiv: 'noun', nomen: 'noun', sustantivo: 'noun',
  verb: 'verb', verbo: 'verb',
  adjective: 'adjective', adjektiv: 'adjective', adjetivo: 'adjective',
  adverb: 'adverb', adverbio: 'adverb',
  other: 'other', andere: 'other', otro: 'other',
};

/** Internal type for any known spelling; nouns are recognised by their article if the type is unknown. */
export function normalizeType(value, article = '') {
  const known = TYPE_ALIASES[String(value ?? '').trim().toLowerCase()];
  if (known) return known;
  return ARTICLES.includes(String(article).trim().toLowerCase()) ? 'noun' : 'other';
}

/**
 * Brings a word from any source (old sheet, import, server) into the internal format.
 * Returns true when something had to be corrected.
 */
export function normalizeWord(w) {
  const before = `${w.type}|${w.article}|${w.level}`;
  w.article = String(w.article ?? '').trim().toLowerCase();
  if (!ARTICLES.includes(w.article)) w.article = '';
  w.type = normalizeType(w.type, w.article);
  if (w.type !== 'noun') w.article = '';
  const level = String(w.level ?? '').trim().toUpperCase();
  w.level = LEVELS.includes(level) ? level : (w.level ? 'B1' : '');
  for (const k of ['stage', 'articleStreak', 'correct', 'wrong']) w[k] = Number(w[k]) || 0;
  return before !== `${w.type}|${w.article}|${w.level}`;
}

export function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const esc = escapeHtml;

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

export const now = () => new Date().toISOString();

function foldUmlauts(s) {
  return s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

/** Key to compare entries: lower case, umlauts folded, without a leading article. Keeps "sich". */
export function wordKey(s) {
  return foldUmlauts(String(s ?? '').trim().toLowerCase())
    .replace(/^(der|die|das)\s+/, '')
    .replace(/[.,;:!?¡¿"„“'()]/g, '')
    .replace(/\s+/g, ' ');
}

/** Looser key for searching: like wordKey(), but also ignores "sich". */
export function searchKey(s) {
  return wordKey(s).replace(/^sich\s+/, '');
}

/** For typed answers: articles are kept. */
export function answerKey(s) {
  return foldUmlauts(String(s ?? '').trim().toLowerCase())
    .replace(/[.,;:!?"„“']/g, '')
    .replace(/\s+/g, ' ');
}

/** "die Bibliothek" with a coloured article, as HTML. */
export function wordTitle(w) {
  if (ARTICLES.includes(w.article)) {
    return `<span class="art art-${esc(w.article)}">${esc(w.article)}</span> ${esc(w.word)}`;
  }
  return esc(w.word);
}

export function wordPlain(w) {
  return (ARTICLES.includes(w.article) ? w.article + ' ' : '') + w.word;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** A number that stays the same for the whole day (word of the day). */
export function daySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

let germanVoice = null;
export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  if (!germanVoice) {
    const voices = synth.getVoices();
    germanVoice = voices.find(v => v.lang === 'de-DE' && /anna|helena|google/i.test(v.name))
      || voices.find(v => v.lang && v.lang.startsWith('de')) || null;
  }
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'de-DE';
  if (germanVoice) utterance.voice = germanVoice;
  utterance.rate = 0.92;
  synth.speak(utterance);
}

export function relTime(iso) {
  if (!iso) return 'noch nie';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'gerade eben';
  if (diff < 3600) return `vor ${Math.round(diff / 60)} Min.`;
  if (diff < 86400) return `vor ${Math.round(diff / 3600)} Std.`;
  const d = Math.round(diff / 86400);
  return d === 1 ? 'gestern' : `vor ${d} Tagen`;
}

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5zm0 0A2.5 2.5 0 0 1 6.5 17H20"/></svg>',
  cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  flame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-7.5z"/></svg>',
  filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/></svg>',
  cloudOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M8.5 6.3A6 6 0 0 1 18 9a4.5 4.5 0 0 1 2.4 8.3M17 18H7a5 5 0 0 1-2.2-9.5"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
};
