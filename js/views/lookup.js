// "Nachschlagen" – dictionary: a word in any language → German entry with grammar, one tap to add.
import * as store from '../store.js';
import * as api from '../api.js';
import { esc, ICONS, LEVELS, TYPE_LABEL, wordTitle, wordPlain, speak } from '../util.js';
import { toast } from '../ui.js';
import { addWord, STATUS_MESSAGE } from '../actions.js';
import { setDraft, lastLevel, rememberLevel } from './edit.js';

// kept while the app is open, so returning to this screen shows the last result
let lastQuery = '';
let lastResult = null;

function grammarLine(c) {
  const parts = [];
  if (c.type === 'noun') {
    parts.push(c.plural ? `Plural: die ${esc(c.plural)}` : 'kein Plural bekannt');
    if (c.genitive) parts.push(`Gen.: ${esc(c.genitive)}`);
  }
  if (c.type === 'verb') {
    if (c.present) parts.push(esc(c.present));
    if (c.preterite) parts.push(esc(c.preterite));
    if (c.perfect) parts.push(esc(c.perfect));
  }
  if (c.comparative) parts.push(esc(c.comparative));
  if (c.superlative) parts.push(esc(c.superlative));
  return parts.join(' · ');
}

export default {
  tab: null, fab: false,
  render(root, [queryString]) {
    const initialQuery = new URLSearchParams(queryString || '').get('q') || '';
    let level = lastLevel();
    let selected = 0;

    root.innerHTML = `
      <div class="navbar">
        <button type="button" class="back" data-close>${ICONS.close}<span class="sr-only">Schließen</span></button>
        <button type="button" class="linkbtn" data-manual style="margin-right:10px">Manuell anlegen</button>
      </div>
      <h1>Nachschlagen</h1>
      <form class="lookup-input" data-form role="search">
        <input name="query" type="search" enterkeyhint="search" placeholder="Wort in jeder Sprache …" aria-label="Wort nachschlagen" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(initialQuery || lastQuery)}">
        <button type="submit" class="icon-btn" aria-label="Suchen" style="background:var(--ink);color:var(--paper);border-radius:12px">${ICONS.search}</button>
      </form>
      <div data-local></div>
      <div data-result class="stack" style="gap:14px"></div>`;

    const form = root.querySelector('[data-form]');
    const input = form.elements.query;
    const resultEl = root.querySelector('[data-result]');
    const localEl = root.querySelector('[data-local]');

    const openForm = partial => { setDraft(partial); location.hash = '#/edit/new'; };
    root.querySelector('[data-close]').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/');
    root.querySelector('[data-manual]').onclick = () => openForm({ word: input.value.trim() });

    const paintLocal = query => {
      const hits = store.searchLocal(query, 3);
      localEl.innerHTML = hits.length ? `
        <section class="stack">
          <h2 class="eyebrow">In deinem Wortschatz</h2>
          <ul class="list">${hits.map(w => `<li><a class="list-item" href="#/word/${encodeURIComponent(w.id)}">
            <span class="grow"><span class="serif" style="font-size:18px">${wordTitle(w)}</span><span class="sub">${esc(w.translation || w.definition || '')}</span></span>${ICONS.chev}</a></li>`).join('')}</ul>
        </section>` : '';
    };

    const paintResult = () => {
      const result = lastResult;
      if (!result) return;
      const candidates = result.candidates || [];
      if (!candidates.length) {
        resultEl.innerHTML = `<div class="empty"><span class="h2">Nichts gefunden</span>
          <span>Prüf die Schreibweise – oder leg das Wort selbst an.</span>
          <button type="button" class="btn" data-manual-empty>Manuell anlegen</button></div>`;
        resultEl.querySelector('[data-manual-empty]').onclick = () => openForm({ word: result.germanTranslation || input.value.trim() });
        return;
      }
      const c = candidates[selected] || candidates[0];
      const duplicates = store.findDuplicates(store.blankWord({ ...c, id: '__probe' }));
      const others = candidates.map((x, i) => [x, i]).filter(([, i]) => i !== selected);
      const grammar = grammarLine(c);
      resultEl.innerHTML = `
        ${result.detected === 'foreign' && result.germanTranslation ? `<span class="small muted">Übersetzt: „${esc(result.query)}“ → <b style="color:var(--ink)">${esc(result.germanTranslation)}</b></span>` : ''}
        <article class="result">
          <div class="row-between" style="align-items:flex-start">
            <div class="stack" style="gap:4px">
              <span class="hw">${wordTitle(c)}</span>
              <span class="small muted">${esc(TYPE_LABEL[c.type] || 'Wortart unbekannt')}${grammar ? ' · ' + grammar : ''}</span>
            </div>
            <button type="button" class="icon-btn" data-speak aria-label="Aussprache anhören" style="border:1px solid #DCCFBB;border-radius:22px;background:var(--paper)">${ICONS.speaker}</button>
          </div>
          ${c.translation ? `<span class="serif" style="font-size:20px">${esc(c.translation)}</span>` : ''}
          ${c.definition ? `<span class="def muted">${esc(c.definition)}</span>` : ''}
          ${c.example ? `<p class="example"><span class="de" style="font-style:italic">„${esc(c.example)}“</span></p>` : ''}
          ${!c.verified ? `<span class="warnline">${ICONS.bulb}<span>Nur maschinell übersetzt – Artikel und Formen bitte prüfen.</span></span>` : ''}
          ${duplicates.length ? `<a class="warnline" style="color:var(--accent);text-decoration:none" href="#/word/${encodeURIComponent(duplicates[0].id)}">${ICONS.book}<span>Schon in deinem Wortschatz: ${esc(wordPlain(duplicates[0]))} →</span></a>` : ''}
          <div class="stack" style="gap:6px"><span class="small muted">Niveau</span>
            <div class="chips wrap" data-levels>${LEVELS.map(l => `<button type="button" class="chip ${l === level ? 'on' : ''}" data-v="${l}" aria-pressed="${l === level}">${l}</button>`).join('')}</div>
          </div>
          <button type="button" class="btn primary block" data-add>${ICONS.plus}Zum Wortschatz hinzufügen</button>
          <button type="button" class="btn block" data-adjust>Vorher anpassen</button>
          ${c.source ? `<span class="src">Quelle: ${esc(c.source)}</span>` : ''}
        </article>
        ${others.length ? `
        <section class="stack">
          <h2 class="eyebrow">Auch möglich</h2>
          <ul class="list">${others.map(([x, i]) => `<li><button type="button" class="list-item" data-pick="${i}">
            <span class="grow"><span class="serif" style="font-size:18px">${wordTitle(x)}</span><span class="sub">${esc(TYPE_LABEL[x.type] || '')}${x.translation ? ' · ' + esc(x.translation) : ''}</span></span>${ICONS.chev}</button></li>`).join('')}</ul>
        </section>` : ''}`;

      resultEl.querySelector('[data-speak]').onclick = () => speak(wordPlain(c));
      resultEl.querySelectorAll('[data-levels] .chip').forEach(b => b.onclick = () => { level = b.dataset.v; rememberLevel(level); paintResult(); });
      resultEl.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
        selected = Number(b.dataset.pick);
        paintResult();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      resultEl.querySelector('[data-add]').onclick = async () => {
        const added = await addWord({ ...c, level });
        if (added.status === 'cancelled') { toast(STATUS_MESSAGE.cancelled); return; }
        toast(STATUS_MESSAGE[added.status], { label: 'Ansehen', run: () => { location.hash = '#/word/' + encodeURIComponent(added.id); } });
        paintResult();
        paintLocal(input.value);
      };
      resultEl.querySelector('[data-adjust]').onclick = () => openForm({ ...c, level });
    };

    const search = async query => {
      query = query.trim();
      if (!query) return;
      lastQuery = query;
      selected = 0;
      paintLocal(query);
      if (!api.isConfigured()) {
        resultEl.innerHTML = `<div class="card stack"><span style="font-weight:600">Wörterbuch noch nicht verbunden</span>
          <span class="small muted" style="line-height:1.5">Das Wörterbuch läuft über deine Google-Tabelle. Richte sie in den Einstellungen ein – oder leg das Wort manuell an.</span>
          <a class="btn dark" href="#/settings">Einstellungen</a></div>`;
        return;
      }
      if (!navigator.onLine) {
        resultEl.innerHTML = `<div class="card stack"><span style="font-weight:600">Offline</span>
          <span class="small muted" style="line-height:1.5">Zum Nachschlagen brauchst du Internet. Du kannst das Wort jetzt manuell anlegen; es wird später synchronisiert.</span></div>`;
        return;
      }
      resultEl.innerHTML = `<div class="empty" style="padding:32px"><div class="spinner" role="status" aria-label="Suche läuft"></div></div>`;
      try {
        lastResult = await api.lookup(query);
        if (lastQuery === query) paintResult();
      } catch (e) {
        resultEl.innerHTML = `<div class="card stack"><span style="font-weight:600;color:var(--die)">Suche fehlgeschlagen</span><span class="small muted">${esc(e.message)}</span>
          <button type="button" class="btn" data-retry>Nochmal versuchen</button></div>`;
        resultEl.querySelector('[data-retry]').onclick = () => search(query);
      }
    };

    form.addEventListener('submit', e => { e.preventDefault(); input.blur(); search(input.value); });
    if (initialQuery) search(initialQuery);
    else if (lastResult && lastQuery) { paintLocal(lastQuery); paintResult(); }
    else setTimeout(() => input.focus(), 50);
  },
};
