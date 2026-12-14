// "Üben" – endless practice (or rounds), filtered by type and level, with streak and record.
import * as store from '../store.js';
import { esc, ICONS, LEVELS, TYPES, TYPE_LABEL, TYPE_LABEL_PLURAL, wordTitle, wordPlain, speak } from '../util.js';
import { openSheet, chipsHtml, toggleChip } from '../ui.js';
import { poolFor, pickWord, makeExercise, checkTyped, record } from '../quiz.js';
import { getPracticeFilter, setPracticeFilter } from './common.js';
import { articleHint } from '../article-rules.js';

const ROUND_OPTIONS = [[0, 'Endlos'], [10, '10'], [20, '20'], [50, '50']];
const CHOICE_KINDS = ['article', 'case', 'meaning', 'preposition']; // answered by tapping an option
const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

function filterSummary(filter) {
  const parts = [filter.types.length ? filter.types.map(t => TYPE_LABEL_PLURAL[t]).join(', ') : 'Alle Wortarten'];
  if (filter.levels.length) parts.push(filter.levels.join(', '));
  return parts.join(' · ');
}

export default {
  tab: 'practice', fab: false,
  render(root) {
    let filter = getPracticeFilter();
    const roundLength = () => Number(store.settings().roundLength) || 0;
    const record_ = () => Number(store.settings().record) || 0;
    const session = {
      streak: 0, bestStreak: 0, answeredCount: 0, correctCount: 0, recentIds: [],
      exercise: null, answered: false, result: null, picked: null, typed: '', revealed: false,
      recordAtStart: record_(), newRecord: false, roundDone: false,
    };
    let advanceTimer = null;

    const nextExercise = () => {
      clearTimeout(advanceTimer);
      if (roundLength() && session.answeredCount >= roundLength()) { session.roundDone = true; paint(); return; }
      const word = pickWord(poolFor(filter), session.recentIds);
      session.exercise = word ? makeExercise(word) : null;
      Object.assign(session, { answered: false, result: null, revealed: false, picked: null, typed: '' });
      if (word) {
        session.recentIds.push(word.id);
        if (session.recentIds.length > 20) session.recentIds.shift();
      }
      paint();
    };

    const answer = (correct, note = '') => {
      if (session.answered) return;
      session.answered = true;
      session.result = { correct, note };
      session.answeredCount += 1;
      if (correct) {
        session.correctCount += 1;
        session.streak += 1;
        session.bestStreak = Math.max(session.bestStreak, session.streak);
        if (session.streak > record_()) {
          store.setSetting('record', session.streak);
          session.newRecord = session.streak > session.recordAtStart;
        }
      } else {
        session.streak = 0;
      }
      record(session.exercise, correct);
      paint();
      if (correct && CHOICE_KINDS.includes(session.exercise.kind)) advanceTimer = setTimeout(nextExercise, 1100);
    };

    const restart = () => {
      Object.assign(session, { answeredCount: 0, correctCount: 0, roundDone: false, streak: 0, bestStreak: 0, recordAtStart: record_(), newRecord: false });
      nextExercise();
    };

    const openFilter = () => {
      let draft = { ...filter };
      let length = roundLength();
      const { el, close } = openSheet('<div data-body class="stack" style="gap:14px"></div>', {
        label: 'Übungsfilter',
        onClose: () => {
          filter = draft;
          setPracticeFilter(filter);
          if (length !== roundLength()) store.setSetting('roundLength', length);
          restart();
        },
      });
      const body = el.querySelector('[data-body]');
      const paintSheet = () => {
        const available = poolFor(draft).length;
        const wrapChips = html => html.replace('class="chips"', 'class="chips wrap"');
        body.innerHTML = `
          <h2 class="h2">Was möchtest du üben?</h2>
          <div class="stack" style="gap:6px"><span class="eyebrow">Wortart</span>${wrapChips(chipsHtml(TYPES.map(t => [t, TYPE_LABEL_PLURAL[t]]), draft.types, 'types', 'Alle'))}</div>
          <div class="stack" style="gap:6px"><span class="eyebrow">Niveau</span>${wrapChips(chipsHtml(LEVELS.map(l => [l, l]), draft.levels, 'levels', 'Alle'))}</div>
          <div class="stack" style="gap:6px"><span class="eyebrow">Runde</span>
            <div class="seg" data-length>${ROUND_OPTIONS.map(([v, label]) => `<button type="button" data-v="${v}" class="${v === length ? 'on' : ''}">${label}</button>`).join('')}</div>
            <span class="small muted">„Endlos“: so viele oder so wenige Wörter, wie du willst.</span>
          </div>
          <button type="button" class="btn dark block" data-done ${available ? '' : 'disabled'}>${available ? `${available} Wörter üben` : 'Keine Wörter für diese Auswahl'}</button>`;
        body.querySelectorAll('[data-group]').forEach(group => group.querySelectorAll('.chip').forEach(chip => chip.onclick = () => {
          draft = { ...draft, [group.dataset.group]: toggleChip(draft[group.dataset.group], chip.dataset.chip) };
          paintSheet();
        }));
        body.querySelectorAll('[data-length] button').forEach(b => b.onclick = () => { length = Number(b.dataset.v); paintSheet(); });
        body.querySelector('[data-done]').onclick = () => close(true);
      };
      paintSheet();
    };

    const headerHtml = () => {
      const length = roundLength();
      return `
        <div class="ex-head">
          <a class="icon-btn" href="#/" aria-label="Übung beenden" style="margin-left:-10px">${ICONS.close}</a>
          <button type="button" class="pill" data-filter style="color:var(--ink);max-width:58%;overflow:hidden">${ICONS.filter}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(filterSummary(filter))}</span></button>
          <span class="streak" title="Richtig in Folge / Rekord">${ICONS.flame}<b>${session.streak}</b><span>/ ${record_()}</span></span>
        </div>
        ${length ? `<div class="bar" style="height:4px"><i style="width:${Math.round(Math.min(session.answeredCount, length) / length * 100)}%"></i></div>` : ''}`;
    };

    const bodyHtml = ex => {
      const w = ex.word;
      const answered = session.answered;
      switch (ex.kind) {
        case 'article':
          return `<span class="eyebrow">${ex.prompt}</span>
            <div class="ex-word"><span class="slot art ${answered ? 'art-' + esc(w.article) : ''}">${answered ? esc(w.article) : '&nbsp;'}</span><span>${esc(w.word)}</span></div>
            ${w.translation ? `<span class="ex-cue">${esc(w.translation)}</span>` : ''}`;
        case 'case': {
          const fill = answered ? (ex.capitalize ? capitalize(ex.answer) : ex.answer) : '&nbsp;';
          return `<span class="eyebrow">${ex.prompt}</span>
            <div class="ex-sentence">${esc(ex.before)}<span class="slot art ${answered && !ex.plural ? 'art-' + esc(w.article) : ''}">${fill}</span>${esc(ex.after)}</div>
            <span class="ex-cue">${wordTitle(w)}${w.translation ? ' · ' + esc(w.translation) : ''}</span>`;
        }
        case 'meaning':
        case 'flashcard':
          return `<span class="eyebrow">${ex.prompt}</span>
            <div class="ex-word ${w.word.length > 14 ? 'sm' : ''}">${wordTitle(w)}</div>
            <span class="ex-cue">${esc(TYPE_LABEL[w.type] || '')}${w.preposition ? ' · ' + esc(w.preposition) : ''}</span>
            ${ex.kind === 'flashcard' && session.revealed ? `<span class="serif" style="font-size:22px">${esc(ex.answer)}</span>` : ''}`;
        case 'recall':
          return `<span class="eyebrow">${ex.prompt}</span>
            <div class="ex-word sm">${esc(ex.cue)}</div>
            <span class="ex-cue">${esc(TYPE_LABEL[w.type] || '')} · ${esc(w.level || '')}</span>
            ${answered ? `<span class="serif" style="font-size:26px">${wordTitle(w)}</span>` : ''}`;
        case 'typing':
          return `<span class="eyebrow">${esc(ex.prompt)}</span>
            <div class="ex-word sm">${ex.cue === wordPlain(w) ? wordTitle(w) : esc(ex.cue)}</div>
            ${w.translation ? `<span class="ex-cue">${esc(w.translation)}</span>` : ''}`;
        case 'preposition':
          return `<span class="eyebrow">${ex.prompt}</span>
            <div class="ex-word sm">${esc(w.word)} <span class="slot">${answered ? esc(ex.answer) : '&nbsp;'}</span> …</div>
            ${w.translation ? `<span class="ex-cue">${esc(w.translation)}</span>` : ''}`;
      }
      return '';
    };

    const optionClass = (ex, option, index) => {
      const base = ex.kind === 'article' ? `a-${option}` : '';
      if (!session.answered) return base;
      if (option === ex.answer) return 'ok';
      if (session.picked === index) return 'bad';
      return base + ' dim';
    };

    const controlsHtml = ex => {
      if (CHOICE_KINDS.includes(ex.kind)) {
        const layout = ex.kind === 'article' ? 'opts3' : ex.kind === 'case' ? 'opts6' : 'optsList';
        return `<div class="${layout}">${ex.options.map((o, i) => `<button type="button" class="opt ${optionClass(ex, o, i)}" data-option="${i}" ${session.answered ? 'aria-disabled="true"' : ''}>${esc(o)}</button>`).join('')}</div>`;
      }
      if (ex.kind === 'flashcard') {
        if (!session.revealed) return `<button type="button" class="btn dark block" data-reveal>Aufdecken</button>`;
        if (!session.answered) return `<div class="grid2"><button type="button" class="btn" data-knew="0">Nicht gewusst</button><button type="button" class="btn primary" data-knew="1">Gewusst</button></div>`;
        return '';
      }
      // recall and typing
      return `<form class="typein" data-typing>
          ${ex.prefix ? `<span class="prefix">${esc(ex.prefix)}</span>` : ''}
          <input name="answer" type="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Antwort" ${session.answered ? 'disabled' : ''} value="${esc(session.typed || '')}">
        </form>
        ${session.answered ? '' : `<div class="grid2"><button type="button" class="btn" data-skip>Weiß nicht</button><button type="button" class="btn dark" data-check>Prüfen</button></div>`}`;
    };

    const feedbackHtml = ex => {
      if (!session.answered) return '';
      const { correct, note } = session.result;
      const w = ex.word;
      let title;
      if (correct) title = session.newRecord && session.streak === record_() ? `Richtig! Neuer Rekord: ${session.streak} in Folge` : 'Richtig!';
      else if (ex.kind === 'article') title = `Es heißt ${ex.answer} ${w.word}.`;
      else if (ex.kind === 'meaning' || ex.kind === 'flashcard') title = `Es bedeutet „${ex.answer}“.`;
      else title = `Richtig wäre: ${ex.kind === 'case' && ex.capitalize ? capitalize(ex.answer) : ex.answer}`;
      const rule = ex.kind === 'article' ? articleHint(w) : null;
      const detailHtml = rule ? rule.html : esc(note || ex.explain || '');
      return `<div class="feedback ${correct ? 'ok' : 'bad'}" role="status">
          <b>${esc(title)}</b>
          ${detailHtml ? `<span>${detailHtml}</span>` : ''}
        </div>`;
    };

    const paint = () => {
      if (session.roundDone) {
        root.innerHTML = `${headerHtml()}
          <div class="empty" style="flex:1;justify-content:center">
            <span class="eyebrow">Runde geschafft</span>
            <span class="serif" style="font-size:56px;color:var(--ink)">${session.correctCount} / ${roundLength()}</span>
            <span>Längste Serie in dieser Runde: <b style="color:var(--ink)">${session.bestStreak}</b> · Rekord: <b style="color:var(--accent)">${record_()}</b></span>
          </div>
          <div class="stack"><button type="button" class="btn dark block" data-again>Neue Runde</button><a class="btn block" href="#/">Fertig</a></div>`;
        root.querySelector('[data-again]').onclick = restart;
        root.querySelector('[data-filter]').onclick = openFilter;
        return;
      }
      const ex = session.exercise;
      if (!ex) {
        const total = store.allWords().length;
        root.innerHTML = `${headerHtml()}
          <div class="empty" style="flex:1;justify-content:center">
            <span class="h2">${total ? 'Keine Wörter für diesen Filter' : 'Noch keine Wörter'}</span>
            <span>${total ? 'Wähle andere Niveaus oder Wortarten.' : 'Füge Wörter hinzu oder verbinde deine Google-Tabelle.'}</span>
            ${total ? '<button type="button" class="btn dark" data-change-filter>Filter ändern</button>' : '<a class="btn dark" href="#/">Zur Startseite</a>'}
          </div>`;
        root.querySelector('[data-filter]').onclick = openFilter;
        const changeFilter = root.querySelector('[data-change-filter]');
        if (changeFilter) changeFilter.onclick = openFilter;
        return;
      }
      const showRecordHint = session.answeredCount === 0 && record_() > 0;
      root.innerHTML = `${headerHtml()}
        <div class="ex">
          <div class="ex-body">${bodyHtml(ex)}
            ${showRecordHint ? `<span class="small muted" style="margin-top:8px">Dein Rekord: ${record_()} Wörter in Folge</span>` : ''}
          </div>
          <div style="min-height:64px;display:flex;flex-direction:column;justify-content:flex-end">${feedbackHtml(ex)}</div>
          ${controlsHtml(ex)}
          ${session.answered ? `<div class="grid2"><button type="button" class="btn" data-say>${ICONS.speaker}Anhören</button><button type="button" class="btn dark" data-next>Weiter</button></div>` : ''}
        </div>`;

      root.querySelector('[data-filter]').onclick = openFilter;
      root.querySelectorAll('[data-option]').forEach(b => b.onclick = () => {
        if (session.answered) return;
        const index = Number(b.dataset.option);
        session.picked = index;
        answer(ex.options[index] === ex.answer);
      });
      const reveal = root.querySelector('[data-reveal]');
      if (reveal) reveal.onclick = () => { session.revealed = true; paint(); };
      root.querySelectorAll('[data-knew]').forEach(b => b.onclick = () => answer(b.dataset.knew === '1'));

      const typingForm = root.querySelector('[data-typing]');
      if (typingForm) {
        const input = typingForm.elements.answer;
        const check = () => {
          if (session.answered) { nextExercise(); return; }
          session.typed = input.value;
          if (!input.value.trim()) { input.focus(); return; }
          const result = checkTyped(ex, input.value);
          answer(result.correct, result.note);
        };
        typingForm.addEventListener('submit', e => { e.preventDefault(); check(); });
        const checkButton = root.querySelector('[data-check]');
        if (checkButton) checkButton.onclick = check;
        const skipButton = root.querySelector('[data-skip]');
        if (skipButton) skipButton.onclick = () => { session.typed = ''; answer(false); };
        if (!session.answered) setTimeout(() => input.focus(), 30);
      }

      const nextButton = root.querySelector('[data-next]');
      if (nextButton) {
        nextButton.onclick = () => nextExercise();
        if (!session.result.correct || !CHOICE_KINDS.includes(ex.kind)) nextButton.focus({ preventScroll: true });
      }
      const sayButton = root.querySelector('[data-say]');
      if (sayButton) sayButton.onclick = () => {
        clearTimeout(advanceTimer);
        speak(ex.kind === 'case' ? ex.before + (ex.capitalize ? capitalize(ex.answer) : ex.answer) + ex.after : wordPlain(ex.word));
      };
    };

    nextExercise();
    return () => clearTimeout(advanceTimer);
  },
};
