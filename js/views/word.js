// Word detail: meaning, grammar, example, article rule, learning progress; edit and delete.
import * as store from '../store.js';
import { esc, ICONS, wordTitle, wordPlain, speak, relTime, TYPE_LABEL } from '../util.js';
import { confirmDialog, toast, dotsHtml } from '../ui.js';
import { articleHint } from '../article-rules.js';
import { stageLabel } from '../quiz.js';

const GENDER_LABEL = { der: 'maskulin', die: 'feminin', das: 'neutrum' };

function fact(label, value) {
  return value ? `<dt>${label}</dt><dd>${esc(value)}</dd>` : '';
}

export default {
  tab: null, fab: false,
  render(root, [id]) {
    const paint = () => {
      const w = store.getWord(id);
      if (!w) {
        root.innerHTML = `<div class="navbar"><a class="back" href="#/words">${ICONS.back}Wörter</a></div>
          <div class="empty"><span class="h2">Wort nicht gefunden</span><span>Vielleicht wurde es gelöscht.</span></div>`;
        return;
      }
      const hint = articleHint(w);
      const correct = Number(w.correct) || 0, wrong = Number(w.wrong) || 0;
      const plural = w.plural ? (w.plural.startsWith('die') ? w.plural : 'die ' + w.plural) : 'kein Plural / unbekannt';
      const facts = [
        w.type === 'noun' ? fact('Plural', plural) : '',
        fact('Genitiv', w.genitive),
        fact('Präsens', w.present), fact('Präteritum', w.preterite), fact('Perfekt', w.perfect),
        fact('Präposition', w.preposition), fact('Komparativ', w.comparative), fact('Superlativ', w.superlative),
      ].join('');

      root.innerHTML = `
        <div class="navbar">
          <button type="button" class="back" data-back>${ICONS.back}Zurück</button>
          <div class="top-actions">
            <a class="icon-btn" href="#/edit/${encodeURIComponent(w.id)}" aria-label="Bearbeiten">${ICONS.edit}</a>
            <button type="button" class="icon-btn danger" data-delete aria-label="Löschen">${ICONS.trash}</button>
          </div>
        </div>

        <header class="stack" style="gap:8px">
          <div class="row-between" style="align-items:center">
            <h1 class="big-word">${wordTitle(w)}</h1>
            <button type="button" class="icon-btn" data-speak aria-label="Aussprache anhören" style="border:1px solid #DCCFBB;border-radius:22px;background:var(--card)">${ICONS.speaker}</button>
          </div>
          <div class="chips wrap">
            <span class="tagchip">${esc(TYPE_LABEL[w.type] || w.type)}</span>
            ${w.level ? `<span class="tagchip">${esc(w.level)}</span>` : ''}
            ${w.type === 'noun' && w.article ? `<span class="tagchip b-${esc(w.article)}">${GENDER_LABEL[w.article] || ''}</span>` : ''}
          </div>
        </header>

        ${w.translation || w.definition ? `
        <section class="card stack" style="gap:6px">
          <span class="eyebrow">Bedeutung</span>
          ${w.translation ? `<span class="serif" style="font-size:23px;line-height:1.25">${esc(w.translation)}</span>` : ''}
          ${w.definition ? `<span class="small muted" style="line-height:1.45">${esc(w.definition)}</span>` : ''}
        </section>` : ''}

        ${facts ? `<dl class="facts">${facts}</dl>` : ''}

        ${w.example ? `
        <section class="stack">
          <h2 class="eyebrow">Beispiel</h2>
          <p class="example"><span class="de">${esc(w.example)}</span></p>
        </section>` : ''}

        ${hint ? `<section class="tip">${ICONS.bulb}<span>${hint.html}</span></section>` : ''}
        ${w.note ? `<section class="tip" style="background:var(--chip)">${ICONS.edit}<span>${esc(w.note)}</span></section>` : ''}

        <section class="stats3" aria-label="Lernstand">
          <div class="stat"><span class="k">${esc(stageLabel(w))}</span>${dotsHtml(w.stage, true)}</div>
          <div class="stat"><span class="k">Treffer</span><span class="v">${correct} / ${correct + wrong}</span></div>
          <div class="stat"><span class="k">Zuletzt geübt</span><span class="v" style="font-size:14px">${esc(relTime(w.lastPracticed))}</span></div>
        </section>`;

      root.querySelector('[data-back]').onclick = () => history.length > 1 ? history.back() : (location.hash = '#/words');
      root.querySelector('[data-speak]').onclick = () => speak(wordPlain(w));
      root.querySelector('[data-delete]').onclick = async () => {
        const confirmed = await confirmDialog({
          title: `„${wordPlain(w)}“ löschen?`,
          text: 'Das Wort und sein Lernstand werden aus deinem Wortschatz entfernt.',
          confirm: 'Löschen', danger: true,
        });
        if (!confirmed) return;
        store.deleteWord(w.id);
        toast('Gelöscht');
        location.hash = '#/words';
      };
    };
    paint();
    return store.subscribe(reason => { if (reason === 'sync' || reason === 'word') paint(); });
  },
};
