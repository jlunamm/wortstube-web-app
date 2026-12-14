// "Wörter" – browse the vocabulary with search, level/type filters and sorting.
import * as store from '../store.js';
import { esc, ICONS, LEVELS, TYPES, TYPE_LABEL_PLURAL, searchKey, wordTitle } from '../util.js';
import { chipsHtml, toggleChip, dotsHtml } from '../ui.js';

const TYPE_SHORT = { noun: 'Subst.', verb: 'Verb', adjective: 'Adj.', adverb: 'Adv.', other: 'Andere' };
const PAGE_SIZE = 150;

// kept while the app is open, so going back to the list keeps the filters
const filter = { query: '', levels: [], types: [], sort: 'alpha', limit: PAGE_SIZE };

function filteredWords() {
  const q = searchKey(filter.query);
  const list = store.allWords().filter(w =>
    (filter.levels.length === 0 || filter.levels.includes(w.level)) &&
    (filter.types.length === 0 || filter.types.includes(w.type)) &&
    (!q || searchKey(w.word).includes(q) || searchKey(w.translation).includes(q) || searchKey(w.definition).includes(q))
  );
  if (filter.sort === 'alpha') list.sort((a, b) => a.word.localeCompare(b.word, 'de'));
  if (filter.sort === 'newest') list.sort((a, b) => String(b.created).localeCompare(String(a.created)));
  if (filter.sort === 'weakest') list.sort((a, b) => (a.stage || 0) - (b.stage || 0) || (b.wrong || 0) - (a.wrong || 0));
  return list;
}

export default {
  tab: 'words', fab: true,
  render(root) {
    root.innerHTML = `
      <div class="row-between">
        <h1>Wörter</h1>
        <span class="small muted" data-count></span>
      </div>
      <label class="searchbox">${ICONS.search}
        <input type="search" placeholder="Suchen – Deutsch oder Spanisch" aria-label="Suchen" value="${esc(filter.query)}" autocomplete="off" autocorrect="off" spellcheck="false">
      </label>
      <div data-chips class="stack" style="gap:8px"></div>
      <div class="seg" role="group" aria-label="Sortierung" data-sort>
        <button type="button" data-v="alpha">A–Z</button><button type="button" data-v="newest">Neueste</button><button type="button" data-v="weakest">Schwächste</button>
      </div>
      <ul class="words" data-list></ul>`;

    const input = root.querySelector('input');
    const chipsEl = root.querySelector('[data-chips]');
    const listEl = root.querySelector('[data-list]');
    const countEl = root.querySelector('[data-count]');

    const paintFilters = () => {
      chipsEl.innerHTML =
        chipsHtml(LEVELS.map(l => [l, l]), filter.levels, 'levels', 'Alle Niveaus') +
        chipsHtml(TYPES.map(t => [t, TYPE_LABEL_PLURAL[t]]), filter.types, 'types', 'Alle Wortarten');
      chipsEl.querySelectorAll('[data-group]').forEach(group => group.querySelectorAll('.chip').forEach(chip => chip.onclick = () => {
        filter[group.dataset.group] = toggleChip(filter[group.dataset.group], chip.dataset.chip);
        filter.limit = PAGE_SIZE;
        paintFilters(); paintList();
      }));
      root.querySelectorAll('[data-sort] button').forEach(b => b.classList.toggle('on', b.dataset.v === filter.sort));
    };

    const paintList = () => {
      const list = filteredWords();
      const total = store.allWords().length;
      countEl.textContent = list.length === total ? `${total} Wörter` : `${list.length} von ${total}`;
      if (!list.length) {
        listEl.innerHTML = `<li class="empty" style="border:0">
          <span>${total ? 'Kein Wort gefunden.' : 'Dein Wortschatz ist noch leer.'}</span>
          ${filter.query ? `<a class="btn primary" href="#/lookup?q=${encodeURIComponent(filter.query)}">„${esc(filter.query)}“ im Wörterbuch suchen</a>` : ''}
        </li>`;
        return;
      }
      listEl.innerHTML = list.slice(0, filter.limit).map(w => `
        <li><a class="word-row" href="#/word/${encodeURIComponent(w.id)}">
          <span class="grow"><span class="w">${wordTitle(w)}</span><span class="t">${esc(w.translation || w.definition || '–')}</span></span>
          <span class="meta"><span class="tag">${esc(w.level || '–')} · ${TYPE_SHORT[w.type] || esc(w.type)}</span>${dotsHtml(w.stage)}</span>
        </a></li>`).join('') +
        (list.length > filter.limit ? `<li style="border:0;padding:16px 0;text-align:center"><button type="button" class="btn small" data-more>Weitere ${Math.min(PAGE_SIZE, list.length - filter.limit)} anzeigen</button></li>` : '');
      const more = listEl.querySelector('[data-more]');
      if (more) more.onclick = () => { filter.limit += PAGE_SIZE; paintList(); };
    };

    input.addEventListener('input', () => { filter.query = input.value; filter.limit = PAGE_SIZE; paintList(); });
    root.querySelectorAll('[data-sort] button').forEach(b => b.onclick = () => { filter.sort = b.dataset.v; paintFilters(); paintList(); });
    paintFilters();
    paintList();
    return store.subscribe(reason => { if (reason !== 'progress') paintList(); });
  },
};
