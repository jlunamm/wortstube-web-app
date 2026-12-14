// "Heute" – start screen: article goal, word of the day, practice shortcuts.
import * as store from '../store.js';
import { esc, ICONS, wordTitle, daySeed, TYPE_LABEL } from '../util.js';
import { mountSyncLine, setPracticeFilter } from './common.js';
import { toast } from '../ui.js';
import { loadBaseVocabulary } from '../base-vocab.js';

function greeting() {
  const hour = new Date().getHours();
  return hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend';
}

/** Prefers weaker words, but stays the same for the whole day. */
function wordOfTheDay(words) {
  if (!words.length) return null;
  const sorted = words.slice().sort((a, b) => (a.stage || 0) - (b.stage || 0) || a.id.localeCompare(b.id));
  const pool = sorted.slice(0, Math.max(10, Math.ceil(sorted.length / 3)));
  return pool[daySeed() % pool.length];
}

export default {
  tab: 'home', fab: true,
  render(root) {
    let unsubscribeSync = null;

    const paint = () => {
      const words = store.allWords();
      const settings = store.settings();
      const nouns = words.filter(w => w.type === 'noun' && w.article);
      const articlesKnown = nouns.filter(w => (w.articleStreak || 0) >= 3).length;
      const mastered = words.filter(w => (w.stage || 0) >= 4).length;
      const percent = nouns.length ? Math.round(articlesKnown / nouns.length * 100) : 0;
      const featured = wordOfTheDay(words);
      const count = type => words.filter(w => w.type === type).length;
      const name = settings.name ? `, ${esc(settings.name)}` : '';
      const date = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

      root.innerHTML = `
        <header class="top">
          <div class="stack" style="gap:6px">
            <span class="eyebrow">${esc(date)}</span>
            <h1>${greeting()}${name}.</h1>
          </div>
          <div class="top-actions">
            <span class="pill" title="Rekord: richtige Antworten in Folge">${ICONS.flame}${Number(settings.record) || 0}</span>
            <a class="icon-btn" href="#/settings" aria-label="Einstellungen">${ICONS.gear}</a>
          </div>
        </header>

        ${words.length === 0 ? `
          <section class="card stack" style="gap:12px">
            <h2 class="h2">Willkommen in deiner Wortstube</h2>
            <p class="muted small" style="margin:0;line-height:1.5">Noch keine Wörter. Verbinde deine Google-Tabelle, lade den Basiswortschatz oder schlag gleich dein erstes Wort nach.</p>
            <a class="btn primary block" href="#/settings">Mit Google-Tabelle verbinden</a>
            <button type="button" class="btn block" data-load-base>Basiswortschatz laden</button>
          </section>` : `
          <section class="card stack" aria-label="Artikel-Ziel">
            <div class="row-between"><span style="font-size:14px;font-weight:600">Artikel-Ziel</span><span class="small muted"><b style="color:var(--ink)">${articlesKnown}</b> von ${nouns.length} Nomen sicher</span></div>
            <div class="bar"><i style="width:${percent}%"></i></div>
            <span class="small muted">${words.length} Wörter · ${mastered} gemeistert</span>
          </section>`}

        ${featured ? `
          <a class="card dark stack" href="#/word/${encodeURIComponent(featured.id)}" style="text-decoration:none;gap:8px;border-radius:22px;padding:20px">
            <span class="eyebrow">Wort des Tages</span>
            <span class="serif" style="font-size:38px;line-height:1.05;font-weight:500">${wordTitle(featured)}</span>
            <span class="small muted">${esc(TYPE_LABEL[featured.type] || '')} · ${esc(featured.level || '')}${featured.plural ? ' · Pl. ' + esc(featured.plural) : ''}</span>
            ${featured.translation ? `<span style="font-size:15px;line-height:1.4">${esc(featured.translation)}</span>` : ''}
            ${featured.example ? `<span class="serif muted" style="font-style:italic;font-size:15px">„${esc(featured.example)}“</span>` : ''}
          </a>` : ''}

        ${words.length ? `
          <section class="stack">
            <h2 class="h2">Üben</h2>
            <ul class="list">
              <li><button type="button" class="list-item" data-start="noun">
                <span class="badge b-der">der</span>
                <span class="grow"><span class="title">Artikel &amp; Kasus</span><span class="sub">${count('noun')} Substantive</span></span>${ICONS.chev}</button></li>
              <li><button type="button" class="list-item" data-start="verb">
                <span class="badge b-die">${ICONS.edit}</span>
                <span class="grow"><span class="title">Verben</span><span class="sub">${count('verb')} Verben · Bedeutung, Formen, Präpositionen</span></span>${ICONS.chev}</button></li>
              <li><button type="button" class="list-item" data-start="adjective">
                <span class="badge b-das">${ICONS.bulb}</span>
                <span class="grow"><span class="title">Adjektive</span><span class="sub">${count('adjective')} Adjektive · Bedeutung, Steigerung</span></span>${ICONS.chev}</button></li>
              <li><button type="button" class="list-item" data-start="">
                <span class="badge" style="background:var(--chip);color:var(--ink)">${ICONS.cards}</span>
                <span class="grow"><span class="title">Alles gemischt</span><span class="sub">${words.length} Wörter</span></span>${ICONS.chev}</button></li>
            </ul>
          </section>` : ''}
        <div data-sync></div>`;

      root.querySelectorAll('[data-start]').forEach(button => button.onclick = () => {
        setPracticeFilter({ levels: [], types: button.dataset.start ? [button.dataset.start] : [] });
        location.hash = '#/practice';
      });
      const loadButton = root.querySelector('[data-load-base]');
      if (loadButton) loadButton.onclick = async () => {
        loadButton.disabled = true;
        try { toast(`${await loadBaseVocabulary()} Wörter geladen`); }
        catch (e) { toast('Laden fehlgeschlagen: ' + e.message); loadButton.disabled = false; }
      };
      if (unsubscribeSync) unsubscribeSync();
      unsubscribeSync = mountSyncLine(root.querySelector('[data-sync]'));
    };

    paint();
    const unsubscribe = store.subscribe(reason => { if (reason !== 'progress') paint(); });
    return () => { unsubscribe(); if (unsubscribeSync) unsubscribeSync(); };
  },
};
