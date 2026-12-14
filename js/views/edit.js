// Form to add a word manually or edit an existing one. Route: #/edit/new or #/edit/<id>.
import * as store from '../store.js';
import { esc, ICONS, TYPES, TYPE_LABEL, LEVELS, ARTICLES, wordPlain } from '../util.js';
import { toast, confirmDialog } from '../ui.js';
import { addWord, STATUS_MESSAGE } from '../actions.js';

let draft = null;
/** Pre-fills the form for a new word (used by the dictionary). */
export function setDraft(partial) { draft = partial; }

const LAST_LEVEL_KEY = 'wortstube.lastLevel';
export const lastLevel = () => localStorage.getItem(LAST_LEVEL_KEY) || 'B2';
export const rememberLevel = level => localStorage.setItem(LAST_LEVEL_KEY, level);

function textInput(name, label, value, placeholder = '') {
  return `<label class="field"><span>${label}</span><input name="${name}" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label>`;
}

export default {
  tab: null, fab: false,
  render(root, [id]) {
    const isNew = id === 'new';
    const existing = isNew ? null : store.getWord(id);
    if (!isNew && !existing) { location.hash = '#/words'; return; }
    const word = isNew ? { type: 'noun', level: lastLevel(), article: '', ...(draft || {}) } : { ...existing };
    draft = null;

    const paint = () => {
      const type = word.type;
      root.innerHTML = `
        <div class="navbar">
          <button type="button" class="back" data-cancel>${ICONS.back}Abbrechen</button>
          <button type="button" class="btn small primary" data-save style="margin-right:10px">Sichern</button>
        </div>
        <h1>${isNew ? 'Neues Wort' : 'Bearbeiten'}</h1>
        <form class="stack" style="gap:14px" novalidate>
          <div class="field"><span>Wortart</span>
            <div class="chips wrap" data-types>${TYPES.map(t => `<button type="button" class="chip ${t === type ? 'on' : ''}" data-v="${t}" aria-pressed="${t === type}">${TYPE_LABEL[t]}</button>`).join('')}</div>
          </div>
          ${type === 'noun' ? `
          <div class="field"><span>Artikel</span>
            <div class="seg arts" data-articles>${ARTICLES.map(a => `<button type="button" class="a-${a} ${word.article === a ? 'on' : ''}" data-v="${a}" aria-pressed="${word.article === a}">${a}</button>`).join('')}</div>
          </div>` : ''}
          ${textInput('word', type === 'verb' ? 'Infinitiv' : 'Wort', word.word, type === 'noun' ? 'z. B. Regal' : '')}
          ${textInput('translation', 'Übersetzung (Spanisch)', word.translation)}
          <label class="field"><span>Definition (Deutsch, optional)</span><textarea name="definition" rows="2">${esc(word.definition)}</textarea></label>
          ${type === 'noun' ? `<div class="grid2">${textInput('plural', 'Plural', word.plural, 'Regale')}${textInput('genitive', 'Genitiv', word.genitive, 'des Regals')}</div>` : ''}
          ${type === 'verb' ? `
            <div class="grid2">${textInput('present', 'Präsens (er/sie/es)', word.present)}${textInput('preterite', 'Präteritum', word.preterite)}</div>
            <div class="grid2">${textInput('perfect', 'Perfekt', word.perfect, 'hat gemacht')}${textInput('preposition', 'Präposition', word.preposition, 'an + Akk')}</div>` : ''}
          ${type === 'adjective' || type === 'adverb' ? `<div class="grid2">${textInput('comparative', 'Komparativ', word.comparative)}${textInput('superlative', 'Superlativ', word.superlative, 'am …sten')}</div>` : ''}
          <div class="field"><span>Niveau</span>
            <div class="chips wrap" data-levels>${LEVELS.map(l => `<button type="button" class="chip ${l === word.level ? 'on' : ''}" data-v="${l}" aria-pressed="${l === word.level}">${l}</button>`).join('')}</div>
          </div>
          <label class="field"><span>Beispielsatz</span><textarea name="example" rows="2">${esc(word.example)}</textarea></label>
          <label class="field"><span>Notiz / Eselsbrücke</span><textarea name="note" rows="2">${esc(word.note)}</textarea></label>
          <button type="submit" class="btn primary block">Sichern</button>
        </form>`;

      const form = root.querySelector('form');
      const collect = () => { new FormData(form).forEach((value, key) => { word[key] = String(value).trim(); }); };
      root.querySelectorAll('[data-types] .chip').forEach(b => b.onclick = () => { collect(); word.type = b.dataset.v; paint(); });
      root.querySelectorAll('[data-levels] .chip').forEach(b => b.onclick = () => { collect(); word.level = b.dataset.v; paint(); });
      root.querySelectorAll('[data-articles] button').forEach(b => b.onclick = () => { collect(); word.article = b.dataset.v; paint(); });
      root.querySelector('[data-cancel]').onclick = () => history.back();

      const save = async event => {
        if (event) event.preventDefault();
        collect();
        if (!word.word) { toast('Bitte das Wort eingeben'); form.elements.word.focus(); return; }
        if (word.type === 'noun') {
          word.word = word.word.charAt(0).toUpperCase() + word.word.slice(1);
          if (!word.article) { toast('Bitte den Artikel wählen'); return; }
        } else {
          word.article = '';
        }
        rememberLevel(word.level);
        if (isNew) {
          const result = await addWord(word);
          toast(STATUS_MESSAGE[result.status]);
          if (result.status !== 'cancelled') location.replace('#/word/' + encodeURIComponent(result.id));
          return;
        }
        const duplicates = store.findDuplicates(word);
        if (duplicates.length) {
          const confirmed = await confirmDialog({ title: `„${wordPlain(duplicates[0])}“ gibt es schon`, text: 'Trotzdem speichern? Dann hast du zwei Einträge.', confirm: 'Trotzdem speichern' });
          if (!confirmed) return;
        }
        store.saveWord(word);
        toast('Gespeichert');
        location.replace('#/word/' + encodeURIComponent(word.id));
      };
      form.addEventListener('submit', save);
      root.querySelector('[data-save]').onclick = save;
    };
    paint();
  },
};
