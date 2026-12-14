// "Einstellungen" – name, connection to the Google Sheet (URL + secret), import/export, reset.
import * as store from '../store.js';
import * as api from '../api.js';
import { esc, ICONS, TYPES, LEVELS } from '../util.js';
import { toast, confirmDialog } from '../ui.js';
import { mountSyncLine } from './common.js';
import { loadBaseVocabulary } from '../base-vocab.js';

const APP_VERSION = '1.1.0';
const XLSX_LIBRARY_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

// ---------- Import / export ----------

// Column headers we understand → field names. Includes the German headers of the old app's Excel export.
const HEADER_TO_FIELD = {
  type: 'type', typ: 'type', wortart: 'type',
  level: 'level', niveau: 'level',
  word: 'word', wort: 'word',
  translation: 'translation', 'übersetzung': 'translation', uebersetzung: 'translation', bedeutung: 'translation',
  definition: 'definition',
  article: 'article', artikel: 'article',
  plural: 'plural', genitive: 'genitive', genitiv: 'genitive',
  present: 'present', 'präsens': 'present', praesens: 'present',
  preterite: 'preterite', 'präteritum': 'preterite', praeteritum: 'preterite',
  perfect: 'perfect', perfekt: 'perfect',
  preposition: 'preposition', 'präposition': 'preposition', praeposition: 'preposition',
  comparative: 'comparative', komparativ: 'comparative',
  superlative: 'superlative', superlativ: 'superlative',
  example: 'example', beispiel: 'example',
  note: 'note', notiz: 'note',
};
const TYPE_ALIASES = {
  noun: 'noun', substantiv: 'noun', nomen: 'noun',
  verb: 'verb',
  adjective: 'adjective', adjektiv: 'adjective',
  adverb: 'adverb',
  other: 'other', andere: 'other',
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Bibliothek konnte nicht geladen werden (Internet?)'));
    document.head.appendChild(script);
  });
}

function parseCsv(text) {
  const firstLine = text.split('\n')[0];
  const separator = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function readRows(file) {
  if (/\.csv$/i.test(file.name)) return parseCsv((await file.text()).replace(/^﻿/, ''));
  if (!window.XLSX) await loadScript(XLSX_LIBRARY_URL);
  const workbook = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
}

function rowsToWords(rows) {
  if (!rows.length) return [];
  const fields = rows[0].map(h => HEADER_TO_FIELD[String(h).trim().toLowerCase()] || null);
  if (!fields.includes('word')) throw new Error('Keine Spalte „Wort“ gefunden');
  const words = [];
  for (const row of rows.slice(1)) {
    const w = {};
    fields.forEach((field, i) => { if (field) w[field] = String(row[i] ?? '').trim(); });
    if (!w.word) continue;
    const article = (w.article || '').toLowerCase();
    w.article = ['der', 'die', 'das'].includes(article) ? article : '';
    w.type = TYPE_ALIASES[(w.type || '').toLowerCase()] || (w.article ? 'noun' : 'other');
    if (!TYPES.includes(w.type)) w.type = 'other';
    w.level = LEVELS.includes((w.level || '').toUpperCase()) ? w.level.toUpperCase() : 'B1';
    words.push(w);
  }
  return words;
}

function exportCsv() {
  const columns = store.FIELDS.filter(f => f !== 'deleted');
  const cell = v => {
    const s = v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(',')].concat(store.allWords().map(w => columns.map(c => cell(w[c])).join(',')));
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `wortstube-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

/** 40 random characters, for SECRET in Code.gs. */
function randomSecret() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

// ---------- View ----------

export default {
  tab: null, fab: false,
  render(root) {
    const cfg = api.config();
    const settings = store.settings();
    root.innerHTML = `
      <div class="navbar"><button type="button" class="back" data-back>${ICONS.back}Zurück</button></div>
      <h1>Einstellungen</h1>

      <section class="stack">
        <h2 class="eyebrow">Du</h2>
        <label class="field"><span>Dein Name (für die Begrüßung)</span><input name="name" value="${esc(settings.name || '')}" autocomplete="given-name"></label>
      </section>

      <section class="stack">
        <h2 class="eyebrow">Google-Tabelle</h2>
        <p class="small muted" style="margin:0;line-height:1.5">URL der Apps-Script-Web-App und derselbe geheime Schlüssel wie <code>SECRET</code> in Code.gs. Anleitung: README im Projektordner.</p>
        <label class="field"><span>Web-App-URL</span><input name="url" type="url" value="${esc(cfg.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <label class="field"><span>Geheimer Schlüssel</span><input name="secret" type="password" value="${esc(cfg.secret)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <button type="button" class="btn dark block" data-connect>Verbinden &amp; testen</button>
        <div data-sync></div>
        ${cfg.url && cfg.secret ? `<button type="button" class="btn block" data-copy-link>Einrichtungslink fürs iPhone kopieren</button>
        <span class="small muted" style="line-height:1.5">Schick ihn dir aufs iPhone und füge ihn in der installierten App oben ins Feld „Web-App-URL“ ein. Der Link enthält deinen Schlüssel: nur an dich selbst schicken und danach löschen.</span>` : `
        <button type="button" class="btn block" data-generate>Zufälligen Schlüssel erzeugen</button>
        <span class="small muted" style="line-height:1.5">Erzeugt einen sicheren Schlüssel, trägt ihn hier ein und kopiert ihn. Füge ihn in Code.gs bei <code>SECRET</code> ein.</span>`}
      </section>

      <section class="stack">
        <h2 class="eyebrow">Daten</h2>
        <button type="button" class="btn block" data-load-base>Basiswortschatz laden</button>
        <label class="btn block" style="cursor:pointer">Importieren (Excel oder CSV)<input type="file" accept=".xlsx,.xls,.csv" data-import hidden></label>
        <span class="small muted" style="line-height:1.5">Funktioniert auch mit dem Excel-Export deiner alten App (Typ, Niveau, Wort, Übersetzung, Artikel …). Vorhandene Wörter werden übersprungen.</span>
        <button type="button" class="btn block" data-export>Als CSV exportieren</button>
      </section>

      <section class="stack">
        <h2 class="eyebrow">Gerät</h2>
        <button type="button" class="btn danger block" data-reset>Lokale Daten auf diesem Gerät löschen</button>
        <span class="small muted" style="line-height:1.5">Die Google-Tabelle bleibt unverändert. Beim nächsten Sync wird alles neu geladen.</span>
      </section>

      <p class="small muted" style="text-align:center;line-height:1.6">Wortstube ${APP_VERSION} · Wörterbuchdaten: Wiktionary (CC BY-SA 4.0) und Google Übersetzer</p>`;

    const urlInput = root.querySelector('[name=url]');
    const secretInput = root.querySelector('[name=secret]');
    const nameInput = root.querySelector('[name=name]');

    root.querySelector('[data-back]').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/');
    nameInput.addEventListener('change', () => store.setSetting('name', nameInput.value.trim()));
    const unsubscribeSync = mountSyncLine(root.querySelector('[data-sync]'));

    // pasting the setup link into the URL field fills in URL and secret
    urlInput.addEventListener('input', () => {
      const value = urlInput.value.trim();
      if (!/[?&]api=/.test(value)) return;
      try {
        const params = new URL(value).searchParams;
        if (params.get('api') && params.get('secret')) {
          urlInput.value = params.get('api');
          secretInput.value = params.get('secret');
          toast('Link erkannt – jetzt „Verbinden & testen“');
        }
      } catch { /* not a valid link */ }
    });

    root.querySelector('[data-connect]').onclick = async event => {
      const button = event.currentTarget;
      api.setConfig({ url: urlInput.value, secret: secretInput.value });
      if (!api.isConfigured()) { toast('URL und Schlüssel eintragen'); return; }
      button.disabled = true;
      button.textContent = 'Teste …';
      try {
        const result = await api.ping();
        toast(`Verbunden · ${result.count} Wörter in der Tabelle`);
        await api.sync();
        window.dispatchEvent(new HashChangeEvent('hashchange')); // re-render this view
      } catch (err) {
        toast('Verbindung fehlgeschlagen: ' + err.message);
        button.disabled = false;
        button.textContent = 'Verbinden & testen';
      }
    };

    const generateButton = root.querySelector('[data-generate]');
    if (generateButton) generateButton.onclick = async () => {
      const secret = randomSecret();
      secretInput.value = secret;
      secretInput.type = 'text';
      try { await navigator.clipboard.writeText(secret); toast('Schlüssel kopiert – jetzt in Code.gs einfügen'); }
      catch { toast('Schlüssel erzeugt – bitte kopieren'); }
    };

    const copyLinkButton = root.querySelector('[data-copy-link]');
    if (copyLinkButton) copyLinkButton.onclick = async () => {
      const c = api.config();
      const link = `${location.origin}${location.pathname}?api=${encodeURIComponent(c.url)}&secret=${encodeURIComponent(c.secret)}`;
      try { await navigator.clipboard.writeText(link); toast('Link kopiert'); }
      catch { prompt('Link kopieren:', link); }
    };

    root.querySelector('[data-load-base]').onclick = async () => {
      try {
        const count = await loadBaseVocabulary();
        toast(count ? `${count} neue Wörter geladen` : 'Alles schon vorhanden');
      } catch (e) {
        toast('Laden fehlgeschlagen: ' + e.message);
      }
    };

    root.querySelector('[data-import]').onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const fresh = [];
        let skipped = 0;
        for (const w of rowsToWords(await readRows(file))) {
          const candidate = store.blankWord(w);
          const repeated = fresh.some(n => n.word === candidate.word && n.type === candidate.type && n.article === candidate.article);
          if (repeated || store.findDuplicates(candidate).length) skipped++;
          else fresh.push(candidate);
        }
        if (fresh.length) store.saveWords(fresh);
        toast(`${fresh.length} importiert${skipped ? `, ${skipped} übersprungen (schon vorhanden)` : ''}`);
      } catch (err) {
        toast('Import fehlgeschlagen: ' + err.message);
      }
      event.target.value = '';
    };

    root.querySelector('[data-export]').onclick = exportCsv;

    root.querySelector('[data-reset]').onclick = async () => {
      const pending = store.pendingCount();
      const confirmed = await confirmDialog({
        title: 'Lokale Daten löschen?',
        text: pending ? `Achtung: ${pending} Änderungen sind noch nicht synchronisiert und gehen verloren.` : 'Alles wird beim nächsten Sync aus der Google-Tabelle neu geladen.',
        confirm: 'Löschen', danger: true,
      });
      if (!confirmed) return;
      store.resetAll();
      toast('Lokale Daten gelöscht');
      api.sync();
    };

    return unsubscribeSync;
  },
};
