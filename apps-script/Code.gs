/**
 * Wortstube – backend for the Google Sheet.
 *
 * One-time setup (see README):
 *  1. Open your sheet → Extensions → Apps Script.
 *  2. Paste this file into Code.gs.
 *  3. Replace SECRET below with your own long random phrase and save.
 *  4. Run the function "setup" once (allow the permissions).
 *  5. Deploy → New deployment → Web app
 *       Execute as: Me · Who has access: Anyone
 *     Enter the URL (…/exec) and the same SECRET in the app under Einstellungen.
 */

// The app must send exactly this phrase with every request. Keep it private.
// Use at least 32 random characters. If it ever leaks, change it here and deploy a new version.
const SECRET = 'CHANGE-ME-to-a-long-random-phrase';

const SHEET_WORDS = 'Words';
const SHEET_SETTINGS = 'Settings';
const FIELDS = [
  'id', 'type', 'level', 'word', 'article', 'plural', 'genitive', 'translation', 'definition', 'example',
  'present', 'preterite', 'perfect', 'preposition', 'comparative', 'superlative', 'note', 'forms',
  'stage', 'articleStreak', 'correct', 'wrong', 'lastPracticed', 'created', 'updated', 'deleted'
];
const NUMERIC_FIELDS = { stage: true, articleStreak: true, correct: true, wrong: true };
const ARTICLES = ['der', 'die', 'das'];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// Values and column names of the first (German) version of the sheet → current names.
const TYPE_ALIASES = {
  noun: 'noun', substantiv: 'noun', nomen: 'noun',
  verb: 'verb',
  adjective: 'adjective', adjektiv: 'adjective',
  adverb: 'adverb',
  other: 'other', andere: 'other',
};
const LEGACY_HEADERS = {
  typ: 'type', niveau: 'level', wort: 'word', artikel: 'article', genitiv: 'genitive', uebersetzung: 'translation',
  beispiel: 'example', praesens: 'present', praeteritum: 'preterite', perfekt: 'perfect', praeposition: 'preposition',
  komparativ: 'comparative', superlativ: 'superlative', notiz: 'note', formen: 'forms', stufe: 'stage',
  artikelSerie: 'articleStreak', richtig: 'correct', falsch: 'wrong', zuletzt: 'lastPracticed', erstellt: 'created',
  geaendert: 'updated', geloescht: 'deleted',
};
const LEGACY_SHEET_WORDS = 'Woerter';
const PURGE_AFTER_DAYS = 60; // soft-deleted rows are removed for good after this many days
const MIN_SECRET_LENGTH = 16;

// ======================================================================
// Setup
// ======================================================================

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  // the first version of the sheet called the tab "Woerter": rename it instead of starting empty
  const legacy = ss.getSheetByName(LEGACY_SHEET_WORDS);
  if (legacy && !ss.getSheetByName(SHEET_WORDS)) legacy.setName(SHEET_WORDS);
  const words = ss.getSheetByName(SHEET_WORDS) || ss.insertSheet(SHEET_WORDS);
  words.getRange(1, 1, words.getMaxRows(), FIELDS.length).setNumberFormat('@');
  if (words.getLastRow() === 0) words.getRange(1, 1, 1, FIELDS.length).setValues([FIELDS]);
  words.getRange(1, 1, 1, words.getLastColumn()).setFontWeight('bold').setBackground('#EFE5D4');
  words.setFrozenRows(1);
  readWords_(); // renames old column names and adds missing columns

  const settings = ss.getSheetByName(SHEET_SETTINGS) || ss.insertSheet(SHEET_SETTINGS);
  settings.getRange(1, 1, settings.getMaxRows(), 3).setNumberFormat('@');
  settings.getRange(1, 1, 1, 3).setValues([['key', 'value', 'updated']]).setFontWeight('bold').setBackground('#EFE5D4');
  settings.setFrozenRows(1);

  Logger.log(secretProblem_() || 'Setup done. SECRET looks fine – now deploy the web app.');
}

/** Returns a description of what is wrong with SECRET, or '' if it is usable. */
function secretProblem_() {
  if (!SECRET || SECRET.indexOf('CHANGE-ME') === 0) return 'Please replace SECRET in Code.gs with your own random phrase.';
  if (SECRET.length < MIN_SECRET_LENGTH) return 'SECRET is too short – use at least ' + MIN_SECRET_LENGTH + ' characters.';
  return '';
}

/** Compares two strings in constant time, so the secret cannot be guessed character by character. */
function safeEquals_(a, b) {
  a = String(a || ''); b = String(b || '');
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

// ======================================================================
// Web app
// ======================================================================

function doGet() {
  return json_({ ok: true, info: 'Wortstube-API läuft. Daten nur per POST mit geheimem Schlüssel.' });
}

function doPost(e) {
  try {
    if (secretProblem_()) return json_({ ok: false, error: 'Server nicht eingerichtet: SECRET in Code.gs ändern' });
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!safeEquals_(body.secret, SECRET)) return json_({ ok: false, error: 'Falscher Schlüssel' });
    switch (body.action) {
      case 'ping': return json_({ ok: true, count: readWords_().rows.filter(function (r) { return !r.deleted; }).length });
      case 'sync': return json_(sync_(body.ops || []));
      case 'lookup': return json_(lookup_(String(body.query || '')));
      default: return json_({ ok: false, error: 'Unbekannte Aktion' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ======================================================================
// Synchronisation
// ======================================================================

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { setup(); sh = ss.getSheetByName(name); }
  return sh;
}

function cellToString_(v) {
  if (v instanceof Date) return v.toISOString();
  return v === null || v === undefined ? '' : String(v);
}

function readWords_() {
  const sh = sheet_(SHEET_WORDS);
  const values = sh.getDataRange().getValues();
  const original = values[0].map(String);
  // rename old German column names, then add missing columns
  const header = original.map(function (h) { return LEGACY_HEADERS[h] || h; });
  FIELDS.forEach(function (f) { if (header.indexOf(f) === -1) header.push(f); });
  if (header.join('|') !== original.join('|')) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  }
  const idCol = header.indexOf('id');
  const rows = [];
  let needsRewrite = false;
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[idCol]) continue;
    const o = {};
    header.forEach(function (h, j) { if (h) o[h] = cellToString_(r[j]); });
    const word = rowToWord_(o);
    if (normalizeWord_(word)) needsRewrite = true;
    rows.push(word);
  }
  return { sh: sh, header: header, rows: rows, needsRewrite: needsRewrite };
}

/** Fixes values from the first version of the sheet (e.g. type "Substantiv"). Returns true if it changed something. */
function normalizeWord_(w) {
  const before = w.type + '|' + w.article + '|' + w.level;
  w.article = String(w.article || '').trim().toLowerCase();
  if (ARTICLES.indexOf(w.article) === -1) w.article = '';
  w.type = TYPE_ALIASES[String(w.type || '').trim().toLowerCase()] || (w.article ? 'noun' : 'other');
  if (w.type !== 'noun') w.article = '';
  const level = String(w.level || '').trim().toUpperCase();
  w.level = LEVELS.indexOf(level) !== -1 ? level : (w.level ? 'B1' : '');
  return before !== w.type + '|' + w.article + '|' + w.level;
}

function rowToWord_(o) {
  const w = {};
  FIELDS.forEach(function (f) { w[f] = o[f] === undefined ? '' : o[f]; });
  Object.keys(NUMERIC_FIELDS).forEach(function (k) { w[k] = Number(w[k]) || 0; });
  w.deleted = w.deleted === true || String(w.deleted).toUpperCase() === 'TRUE' || w.deleted === '1';
  if (w.forms) { try { w.forms = JSON.parse(w.forms); } catch (e) { w.forms = null; } } else { w.forms = null; }
  return w;
}

function wordToRow_(w, header) {
  return header.map(function (h) {
    const v = w[h];
    if (h === 'forms') return v ? (typeof v === 'string' ? v : JSON.stringify(v)) : '';
    if (h === 'deleted') return v ? 'TRUE' : 'FALSE';
    return v === null || v === undefined ? '' : String(v);
  });
}

function normalizeIncoming_(w) {
  const o = {};
  FIELDS.forEach(function (f) {
    const v = w[f];
    if (f === 'forms') o[f] = v ? JSON.stringify(v) : '';
    else if (f === 'deleted') o[f] = v ? 'TRUE' : 'FALSE';
    else o[f] = v === null || v === undefined ? '' : String(v);
  });
  return o;
}

function sync_(ops) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const data = readWords_();
    const indexById = {};
    data.rows.forEach(function (r, i) { indexById[r.id] = i; });
    let changed = data.needsRewrite; // write back values that had to be corrected
    let incomingSettings = null;

    ops.forEach(function (op) {
      if (op.kind === 'settings') { incomingSettings = op.settings; return; }
      if (op.kind !== 'word' || !op.word || !op.word.id) return;
      const w = op.word;
      const idx = indexById[w.id];
      const incoming = rowToWord_(normalizeIncoming_(w));
      normalizeWord_(incoming);
      if (idx === undefined) {
        data.rows.push(incoming);
        indexById[w.id] = data.rows.length - 1;
        changed = true;
      } else if (String(w.updated || '') >= String(data.rows[idx].updated || '')) {
        // last write wins
        data.rows[idx] = incoming;
        changed = true;
      }
    });

    const cutoff = new Date(Date.now() - PURGE_AFTER_DAYS * 864e5).toISOString();
    const before = data.rows.length;
    data.rows = data.rows.filter(function (r) { return !(r.deleted && String(r.updated) < cutoff); });
    if (data.rows.length !== before) changed = true;

    if (changed) writeAll_(data);
    return {
      ok: true,
      words: data.rows.filter(function (r) { return !r.deleted; }),
      settings: syncSettings_(incomingSettings),
    };
  } finally {
    lock.releaseLock();
  }
}

function writeAll_(data) {
  const sh = data.sh, header = data.header;
  const values = data.rows.map(function (r) { return wordToRow_(r, header); });
  const lastRow = sh.getLastRow();
  const needed = values.length + 1;
  if (sh.getMaxRows() < needed) sh.insertRowsAfter(sh.getMaxRows(), needed - sh.getMaxRows());
  if (lastRow > 1) sh.getRange(2, 1, lastRow - 1, header.length).clearContent();
  if (values.length) {
    const range = sh.getRange(2, 1, values.length, header.length);
    range.setNumberFormat('@');
    range.setValues(values);
  }
}

function syncSettings_(incoming) {
  const sh = sheet_(SHEET_SETTINGS);
  const values = sh.getDataRange().getValues();
  let stored = {}, stamp = '';
  for (let i = 1; i < values.length; i++) {
    if (!values[i][0]) continue;
    stored[values[i][0]] = cellToString_(values[i][1]);
    if (cellToString_(values[i][2]) > stamp) stamp = cellToString_(values[i][2]);
  }
  if (incoming && String(incoming.updated || '') >= stamp) {
    const rows = Object.keys(incoming).filter(function (k) { return k !== 'updated'; })
      .map(function (k) { return [k, String(incoming[k]), String(incoming.updated || '')]; });
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
    if (rows.length) {
      const range = sh.getRange(2, 1, rows.length, 3);
      range.setNumberFormat('@');
      range.setValues(rows);
    }
    stored = {};
    rows.forEach(function (row) { stored[row[0]] = row[1]; });
    stamp = String(incoming.updated || '');
  }
  const out = { updated: stamp };
  Object.keys(stored).forEach(function (k) {
    const v = stored[k];
    out[k] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  });
  return out;
}

// ======================================================================
// Dictionary: Wiktionary (grammar) + Google Translate
// ======================================================================

// German Wiktionary part-of-speech names → app types
const PART_OF_SPEECH = {
  'Substantiv': 'noun',
  'Verb': 'verb', 'Hilfsverb': 'verb', 'Modalverb': 'verb',
  'Adjektiv': 'adjective',
  'Adverb': 'adverb', 'Lokaladverb': 'adverb', 'Temporaladverb': 'adverb', 'Modaladverb': 'adverb',
  'Pronominaladverb': 'adverb', 'Kausaladverb': 'adverb',
  'Präposition': 'other', 'Konjunktion': 'other', 'Subjunktion': 'other', 'Partikel': 'other',
  'Gradpartikel': 'other', 'Fokuspartikel': 'other', 'Modalpartikel': 'other', 'Interjektion': 'other',
  'Redewendung': 'other', 'Sprichwort': 'other', 'Pronomen': 'other', 'Indefinitpronomen': 'other',
};
const INFLECTED_FORMS = ['Deklinierte Form', 'Konjugierte Form', 'Komparativ', 'Superlativ', 'Partizip I', 'Partizip II'];
const ARTICLE_BY_GENDER = { m: 'der', f: 'die', n: 'das' };

function lookup_(query) {
  query = query.trim().slice(0, 80);
  if (!query) return { ok: true, query: query, candidates: [] };

  const direct = parsePages_(wikiFetch_(variants_(query)));
  let detected = 'german', germanTranslation = '';
  let candidates = direct.entries;

  // only an inflected form found (e.g. "ging")? → look up the base form
  if (!candidates.length && direct.lemmas.length) {
    candidates = parsePages_(wikiFetch_(direct.lemmas.slice(0, 3))).entries;
  }

  if (!candidates.length) {
    detected = 'foreign';
    let translated = '';
    try { translated = LanguageApp.translate(query, '', 'de'); } catch (e) { translated = ''; }
    germanTranslation = translated;
    const hintArticle = ((translated.match(/^(der|die|das)\s+/i) || [])[1] || '').toLowerCase();
    const main = stripArticle_(translated);
    let titles = [];
    if (main) titles = titles.concat(variants_(main));
    direct.glosses.forEach(function (g) { titles = titles.concat(variants_(g)); });
    titles = unique_(titles).slice(0, 20);
    if (titles.length) {
      const order = unique_([main].concat(direct.glosses)).map(function (t) { return t.toLowerCase(); });
      candidates = parsePages_(wikiFetch_(titles)).entries.sort(function (a, b) {
        const ia = order.indexOf(a.word.toLowerCase()), ib = order.indexOf(b.word.toLowerCase());
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      if (hintArticle && candidates.length > 1) {
        // same spelling: the article suggested by the translation first (der/die See)
        candidates.sort(function (a, b) {
          if (a.word.toLowerCase() !== b.word.toLowerCase()) return 0;
          return (a.article === hintArticle ? -1 : 0) - (b.article === hintArticle ? -1 : 0);
        });
      }
    }
    if (!candidates.length && main && main.toLowerCase() !== query.toLowerCase()) {
      candidates = [{
        word: main, type: hintArticle ? 'noun' : '', article: hintArticle, plural: '', genitive: '',
        translation: query, definition: '', example: '', verified: false, source: 'Google Übersetzer',
      }];
    }
  }

  candidates = dedupe_(candidates).slice(0, 6);

  // add a Spanish translation where Wiktionary has none
  let translations = 0;
  candidates.forEach(function (c, i) {
    if (c.translation) return;
    if (detected === 'foreign' && i === 0 && looksSpanish_(query)) { c.translation = query; return; }
    if (translations >= 4) return;
    try { c.translation = LanguageApp.translate(c.word, 'de', 'es'); translations++; } catch (e) { /* ignore */ }
  });

  return { ok: true, query: query, detected: detected, germanTranslation: germanTranslation, candidates: candidates };
}

function looksSpanish_(s) { return /[áéíóúñ¿¡]/i.test(s); }

function variants_(q) {
  const t = q.trim();
  return unique_([t, t.charAt(0).toUpperCase() + t.slice(1), t.toLowerCase()]);
}

function unique_(arr) {
  const seen = {}, out = [];
  arr.forEach(function (x) { x = String(x || '').trim(); if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
  return out;
}

function stripArticle_(s) {
  return String(s || '').trim().replace(/^(der|die|das|ein|eine)\s+/i, '').replace(/[.!?]+$/, '').trim();
}

function dedupe_(candidates) {
  const seen = {};
  return candidates.filter(function (c) {
    const k = c.type + '|' + c.article + '|' + c.word;
    if (seen[k]) return false;
    seen[k] = 1;
    return true;
  });
}

function wikiFetch_(titles) {
  if (!titles.length) return [];
  const url = 'https://de.wiktionary.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main' +
    '&format=json&formatversion=2&redirects=1&titles=' + encodeURIComponent(titles.join('|'));
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': 'Wortstube/1.0 (personal vocabulary app)' } });
  if (res.getResponseCode() !== 200) return [];
  const data = JSON.parse(res.getContentText());
  const pages = (data.query && data.query.pages) || [];
  const byTitle = {};
  pages.forEach(function (p) {
    if (p.missing || !p.revisions) return;
    byTitle[p.title] = { title: p.title, text: p.revisions[0].slots.main.content };
  });
  // keep the order of the request, following normalisations and redirects
  const renamed = {};
  ((data.query && data.query.normalized) || []).concat((data.query && data.query.redirects) || [])
    .forEach(function (n) { renamed[n.from] = n.to; });
  const out = [];
  unique_(titles.map(function (t) { const x = renamed[t] || t; return renamed[x] || x; }))
    .forEach(function (t) { if (byTitle[t]) out.push(byTitle[t]); });
  return out;
}

/** Splits Wiktionary pages into German entries, base-form references and glosses of foreign entries. */
function parsePages_(pages) {
  const entries = [], lemmas = [], glosses = [];
  pages.forEach(function (page) {
    page.text.split(/^==(?!=)/m).slice(1).forEach(function (section) {
      const langMatch = section.match(/^[^\n]*\{\{Sprache\|([^}]+)\}\}/);
      const lang = langMatch ? langMatch[1] : '';
      if (lang === 'Deutsch') {
        section.split(/^===(?!=)/m).slice(1).forEach(function (part) {
          const head = part.split('\n')[0];
          const posMatch = head.match(/\{\{Wortart\|([^|}]+)\|Deutsch\}\}/);
          if (!posMatch) return;
          const pos = posMatch[1];
          if (INFLECTED_FORMS.indexOf(pos) !== -1) {
            const base = part.match(/\{\{Grundformverweis[^|}]*\|([^|}#]+)/);
            if (base) lemmas.push(base[1].trim());
            return;
          }
          const type = PART_OF_SPEECH[pos];
          if (!type) return;
          const entry = parseEntry_(page.title, type, head, part);
          if (entry) entries.push(entry);
        });
      } else if (lang) {
        // foreign-language entry: its German meanings are translation candidates
        block_(section, 'Bedeutungen').slice(0, 3).forEach(function (line) {
          clean_(line).split(/[,;]/).forEach(function (t) {
            t = t.replace(/\(.*?\)/g, '').trim();
            if (t && t.split(/\s+/).length <= 3 && t.length < 40) glosses.push(stripArticle_(t));
          });
        });
      }
    });
  });
  return { entries: entries, lemmas: unique_(lemmas), glosses: unique_(glosses).slice(0, 5) };
}

function tableValue_(text, key) {
  const re = new RegExp('\\|\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=\\s*([^\\n|]*)');
  const m = text.match(re);
  if (!m) return '';
  const v = clean_(m[1]).trim();
  return v === '—' || v === '-' ? '' : v;
}

function parseEntry_(title, type, head, text) {
  const e = {
    word: title, type: type, article: '', plural: '', genitive: '', translation: '', definition: '', example: '',
    present: '', preterite: '', perfect: '', preposition: '', comparative: '', superlative: '', note: '', forms: null,
    verified: true, source: 'Wiktionary (CC BY-SA 4.0)',
  };
  if (type === 'noun') {
    let gender = tableValue_(text, 'Genus') || tableValue_(text, 'Genus 1');
    if (!gender) { const g = head.match(/\{\{([mfn])\}\}/); gender = g ? g[1] : ''; }
    e.article = ARTICLE_BY_GENDER[gender] || '';
    if (!e.article) return null;
    e.plural = tableValue_(text, 'Nominativ Plural') || tableValue_(text, 'Nominativ Plural 1');
    const genSg = tableValue_(text, 'Genitiv Singular') || tableValue_(text, 'Genitiv Singular 1');
    if (genSg) e.genitive = (e.article === 'die' ? 'der ' : 'des ') + genSg;
    const forms = {
      ns: tableValue_(text, 'Nominativ Singular') || tableValue_(text, 'Nominativ Singular 1'),
      gs: genSg,
      ds: tableValue_(text, 'Dativ Singular') || tableValue_(text, 'Dativ Singular 1'),
      as: tableValue_(text, 'Akkusativ Singular') || tableValue_(text, 'Akkusativ Singular 1'),
      np: e.plural,
      gp: tableValue_(text, 'Genitiv Plural') || tableValue_(text, 'Genitiv Plural 1'),
      dp: tableValue_(text, 'Dativ Plural') || tableValue_(text, 'Dativ Plural 1'),
      ap: tableValue_(text, 'Akkusativ Plural') || tableValue_(text, 'Akkusativ Plural 1'),
    };
    if (forms.ns || forms.ds || forms.as) e.forms = forms;
  }
  if (type === 'verb') {
    e.present = tableValue_(text, 'Präsens_er, sie, es');
    e.preterite = tableValue_(text, 'Präteritum_ich');
    const participle = tableValue_(text, 'Partizip II');
    const auxiliary = tableValue_(text, 'Hilfsverb') || tableValue_(text, 'Hilfsverb1');
    if (participle) e.perfect = (/sein/.test(auxiliary) ? 'ist ' : 'hat ') + participle;
    if (/\{\{refl\.?\}\}|reflexiv/.test(block_(text, 'Bedeutungen').join(' ')) && /\bsich\b/.test(text)) e.note = 'oft reflexiv (sich …)';
  }
  if (type === 'adjective' || type === 'adverb') {
    e.comparative = tableValue_(text, 'Komparativ');
    const sup = tableValue_(text, 'Superlativ');
    e.superlative = sup ? (/^am\s/.test(sup) ? sup : 'am ' + sup) : '';
  }
  e.definition = block_(text, 'Bedeutungen').map(clean_).filter(Boolean).slice(0, 2).join(' · ');
  const examples = block_(text, 'Beispiele').map(clean_).filter(function (s) { return s && !/fehlen/i.test(s); });
  e.example = examples[0] || '';
  const spanish = text.match(/^\*\{\{es\}\}:(.*)$/m);
  if (spanish) {
    const words = [], re = /\{\{Üt?\|es\|([^}|]+)/g;
    let m;
    while ((m = re.exec(spanish[1])) && words.length < 3) words.push(m[1].trim());
    e.translation = unique_(words).join(', ');
  }
  return e;
}

/** Lines of a section such as {{Bedeutungen}} or {{Beispiele}}. */
function block_(text, name) {
  const i = text.indexOf('{{' + name + '}}');
  if (i < 0) return [];
  const rest = text.slice(i + name.length + 4).split('\n');
  const out = [];
  for (let k = 0; k < rest.length; k++) {
    const line = rest[k];
    if (k === 0 && !line.trim()) continue;
    if (/^:/.test(line)) { if (/^:\[/.test(line)) out.push(line.replace(/^:\[[^\]]*\]\s*/, '')); continue; }
    if (!line.trim()) continue;
    break;
  }
  return out;
}

/** Removes wiki markup. */
function clean_(s) {
  return String(s || '')
    .replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<sup>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '')
    .replace(/\{\{K\|([^}]*)\}\}/g, function (_, a) { return '(' + a.split('|').filter(function (x) { return x.indexOf('=') < 0; }).join(', ') + ')'; })
    .replace(/\{\{(?:Ü|Üt|L)\|[^|}]*\|([^|}]+)[^}]*\}\}/g, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[,;:]\s*/, '')
    .trim();
}

// ======================================================================
// Manual test in the editor: select the function, run it, read the log.
// ======================================================================
function testLookup() {
  ['estantería', 'Regal', 'nachschlagen', 'gemütlich', 'ging', 'shelf'].forEach(function (q) {
    Logger.log(q + ' → ' + JSON.stringify(lookup_(q).candidates.slice(0, 2)));
  });
}
