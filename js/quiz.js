// Practice engine: picks words, builds exercises, grades answers. Prompts shown to the user are German.
import * as store from './store.js';
import { MAX_STAGE, shuffle, answerKey, wordKey } from './util.js';

// ---------------- Picking words ----------------

/** Words that match the practice filter { levels: [], types: [] } (empty = all). */
export function poolFor(filter) {
  const levels = filter.levels || [], types = filter.types || [];
  return store.allWords().filter(w =>
    (levels.length === 0 || levels.includes(w.level)) &&
    (types.length === 0 || types.includes(w.type)) &&
    (w.type === 'noun' ? !!w.article : !!(w.translation || w.definition))
  );
}

/** Weak, often-missed and long-unseen words get a higher weight. */
function weight(w) {
  const stage = Number(w.stage) || 0;
  const correct = Number(w.correct) || 0, wrong = Number(w.wrong) || 0;
  const base = Math.pow(MAX_STAGE + 1 - stage, 2);
  const errorRate = (wrong + 1) / (correct + wrong + 2);
  const hours = w.lastPracticed ? (Date.now() - new Date(w.lastPracticed).getTime()) / 36e5 : 72;
  const recency = Math.min(3, 0.4 + hours / 24);
  let result = base * (0.5 + errorRate) * recency;
  if (w.type === 'noun' && (Number(w.articleStreak) || 0) < 3) result *= 1.5; // goal: never miss an article
  return result;
}

export function pickWord(pool, recentIds) {
  if (pool.length === 0) return null;
  const avoid = new Set(recentIds.slice(-Math.min(6, pool.length - 1)));
  const candidates = pool.filter(w => !avoid.has(w.id));
  const list = candidates.length ? candidates : pool;
  const weights = list.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (let i = 0; i < list.length; i++) { x -= weights[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
}

// ---------------- Declension ----------------

const DEFINITE = {
  der: { nom: 'der', acc: 'den', dat: 'dem', gen: 'des' },
  die: { nom: 'die', acc: 'die', dat: 'der', gen: 'der' },
  das: { nom: 'das', acc: 'das', dat: 'dem', gen: 'des' },
  plural: { nom: 'die', acc: 'die', dat: 'den', gen: 'der' },
};
const INDEFINITE = {
  der: { nom: 'ein', acc: 'einen', dat: 'einem', gen: 'eines' },
  die: { nom: 'eine', acc: 'eine', dat: 'einer', gen: 'einer' },
  das: { nom: 'ein', acc: 'ein', dat: 'einem', gen: 'eines' },
};
const CASE_LABEL = { nom: 'Nominativ', acc: 'Akkusativ', dat: 'Dativ', gen: 'Genitiv' };
const DEFINITE_OPTIONS = ['der', 'die', 'das', 'den', 'dem', 'des'];
const INDEFINITE_OPTIONS = ['ein', 'eine', 'einen', 'einem', 'einer', 'eines'];

// German sentences with a gap (___) before the noun ({N}); "why" explains the case to the learner.
const SENTENCES = {
  definite: [
    { text: '___ {N} ist wirklich interessant.', grammaticalCase: 'nom', why: 'Subjekt des Satzes' },
    { text: 'Wo ist eigentlich ___ {N}?', grammaticalCase: 'nom', why: 'Subjekt nach „sein“' },
    { text: 'Mir gefällt ___ {N} sehr.', grammaticalCase: 'nom', why: 'Subjekt bei „gefallen“' },
    { text: 'Ich habe ___ {N} lange gesucht.', grammaticalCase: 'acc', why: 'direktes Objekt' },
    { text: 'Wir sprechen gerade über ___ {N}.', grammaticalCase: 'acc', why: '„sprechen über“ + Akkusativ' },
    { text: 'Ohne ___ {N} geht es nicht.', grammaticalCase: 'acc', why: '„ohne“ + Akkusativ' },
    { text: 'Das ist nur für ___ {N}.', grammaticalCase: 'acc', why: '„für“ + Akkusativ' },
    { text: 'Was hältst du von ___ {N}?', grammaticalCase: 'dat', why: '„von“ + Dativ' },
    { text: 'Was machst du mit ___ {N}?', grammaticalCase: 'dat', why: '„mit“ + Dativ' },
    { text: 'Seit ___ {N} ist alles anders.', grammaticalCase: 'dat', why: '„seit“ + Dativ' },
    { text: 'Wir haben gestern von ___ {N} gesprochen.', grammaticalCase: 'dat', why: '„von“ + Dativ' },
    { text: 'Wegen ___ {N} komme ich später.', grammaticalCase: 'gen', why: '„wegen“ + Genitiv' },
    { text: 'Trotz ___ {N} bleiben wir optimistisch.', grammaticalCase: 'gen', why: '„trotz“ + Genitiv' },
  ],
  indefinite: [
    { text: 'Das ist ___ {N}.', grammaticalCase: 'nom', why: 'Prädikativ nach „sein“' },
    { text: 'Hier fehlt noch ___ {N}.', grammaticalCase: 'nom', why: 'Subjekt bei „fehlen“' },
    { text: 'Ich brauche dringend ___ {N}.', grammaticalCase: 'acc', why: 'direktes Objekt' },
    { text: 'Hast du schon ___ {N}?', grammaticalCase: 'acc', why: 'direktes Objekt' },
    { text: 'Ich träume von ___ {N}.', grammaticalCase: 'dat', why: '„von“ + Dativ' },
    { text: 'Er kam mit ___ {N} zurück.', grammaticalCase: 'dat', why: '„mit“ + Dativ' },
  ],
  plural: [
    { text: '___ {N} sind wirklich interessant.', grammaticalCase: 'nom', why: 'Subjekt, Plural' },
    { text: 'Ich habe ___ {N} lange gesucht.', grammaticalCase: 'acc', why: 'direktes Objekt, Plural' },
    { text: 'Was hältst du von ___ {N}?', grammaticalCase: 'dat', why: '„von“ + Dativ Plural' },
    { text: 'Was machst du mit ___ {N}?', grammaticalCase: 'dat', why: '„mit“ + Dativ Plural' },
  ],
};

const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

function cleanPlural(p) {
  const s = String(p || '').trim().replace(/^die\s+/i, '');
  if (!s || s === '-' || s === '—' || /kein/i.test(s)) return '';
  return s;
}

/** Weak masculine nouns (der Junge → den Jungen). */
function isWeakMasculine(w) {
  if (w.article !== 'der') return false;
  const genitive = String(w.genitive || '').replace(/^des\s+/i, '');
  if (genitive) return /e?n$/.test(genitive) && !/ens$/.test(genitive) && genitive !== w.word;
  return /(e|ent|ant|ist|oge|at|and|graf|soph|nom)$/.test(w.word);
}

/** Singular form of a noun in the given case – or null when we cannot be sure. */
function singularForm(w, grammaticalCase) {
  const forms = w.forms && typeof w.forms === 'object' ? w.forms : null;
  if (forms) {
    const known = { nom: forms.ns || w.word, acc: forms.as, dat: forms.ds, gen: forms.gs }[grammaticalCase];
    if (known) return known;
  }
  if (grammaticalCase === 'nom') return w.word;
  if (w.article === 'die') return w.word;
  const genitive = String(w.genitive || '').replace(/^des\s+/i, '').trim();
  if (w.article === 'das') return grammaticalCase === 'gen' ? (genitive || null) : w.word;
  if (w.article === 'der') {
    if (isWeakMasculine(w)) return genitive && /e?n$/.test(genitive) ? genitive : null;
    return grammaticalCase === 'gen' ? (genitive || null) : w.word;
  }
  return null;
}

function pluralForm(w, grammaticalCase) {
  const forms = w.forms && typeof w.forms === 'object' ? w.forms : null;
  const plural = cleanPlural(w.plural);
  if (!plural) return null;
  if (forms) {
    const known = { nom: forms.np, acc: forms.ap, dat: forms.dp, gen: forms.gp }[grammaticalCase];
    if (known) return known;
  }
  if (grammaticalCase === 'dat') return /([ns]|a)$/.test(plural) ? plural : plural + 'n';
  return plural;
}

function makeCaseExercise(w) {
  const useIndefinite = Math.random() < 0.3;
  const usePlural = !useIndefinite && Math.random() < 0.25 && !!cleanPlural(w.plural);
  const set = usePlural ? 'plural' : (useIndefinite ? 'indefinite' : 'definite');
  for (const sentence of shuffle(SENTENCES[set])) {
    const form = usePlural ? pluralForm(w, sentence.grammaticalCase) : singularForm(w, sentence.grammaticalCase);
    if (!form) continue;
    const table = usePlural ? DEFINITE.plural : (useIndefinite ? INDEFINITE : DEFINITE)[w.article];
    const answer = table[sentence.grammaticalCase];
    const atStart = sentence.text.startsWith('___');
    const [before, after] = sentence.text.split('___');
    return {
      kind: 'case', word: w, plural: usePlural,
      prompt: usePlural ? 'Ergänze den Artikel (Plural)' : 'Ergänze den Artikel',
      before, after: after.replace('{N}', form),
      options: useIndefinite ? INDEFINITE_OPTIONS : DEFINITE_OPTIONS,
      answer, capitalize: atStart,
      explain: `${CASE_LABEL[sentence.grammaticalCase]} – ${sentence.why}: ${atStart ? capitalize(answer) : answer} ${form}`,
    };
  }
  return null;
}

// ---------------- Exercise types ----------------

function makeArticleExercise(w) {
  const plural = cleanPlural(w.plural);
  return {
    kind: 'article', word: w, prompt: 'Welcher Artikel?', options: ['der', 'die', 'das'], answer: w.article,
    explain: plural ? `${w.article} ${w.word} · Plural: die ${plural}` : `${w.article} ${w.word}`,
  };
}

function makeMeaningExercise(w) {
  const correct = w.translation || w.definition;
  if (!correct) return null;
  const others = store.allWords().filter(o => o.id !== w.id && (o.translation || o.definition)
    && wordKey(o.translation || o.definition) !== wordKey(correct));
  const sameType = others.filter(o => o.type === w.type);
  const source = sameType.length >= 3 ? sameType : others;
  if (source.length < 3) return makeFlashcard(w);
  const distractors = [];
  for (const o of shuffle(source)) {
    const t = o.translation || o.definition;
    if (!distractors.some(d => wordKey(d) === wordKey(t))) distractors.push(t);
    if (distractors.length === 3) break;
  }
  return {
    kind: 'meaning', word: w, prompt: 'Was bedeutet …', options: shuffle([correct, ...distractors]), answer: correct,
    explain: w.example ? w.example : (w.definition && w.translation ? w.definition : ''),
  };
}

function makeFlashcard(w) {
  return { kind: 'flashcard', word: w, prompt: 'Weißt du, was es bedeutet?', answer: w.translation || w.definition, explain: w.example || '' };
}

function makeRecallExercise(w) {
  if (!w.translation) return null;
  const expected = w.type === 'noun' && w.article ? `${w.article} ${w.word}` : w.word;
  return {
    kind: 'recall', word: w,
    prompt: w.type === 'noun' ? 'Wie heißt das auf Deutsch? (mit Artikel)' : 'Wie heißt das auf Deutsch?',
    cue: w.translation, answer: expected, explain: w.example || '',
  };
}

function makePluralExercise(w) {
  const plural = cleanPlural(w.plural);
  if (!plural) return null;
  return { kind: 'typing', form: 'plural', word: w, prompt: 'Wie lautet der Plural?', cue: `${w.article} ${w.word}`, prefix: 'die', answer: plural, explain: `die ${plural}` };
}

function makeFormExercise(w) {
  const options = [];
  if (w.type === 'verb') {
    if (w.perfect) options.push({ form: 'perfect', label: 'Perfekt (er/sie/es)', answer: w.perfect });
    if (w.preterite) options.push({ form: 'preterite', label: 'Präteritum (er/sie/es)', answer: w.preterite });
    if (w.preposition && (Math.random() < 0.5 || !options.length)) {
      const exercise = makePrepositionExercise(w);
      if (exercise) return exercise;
    }
  }
  if (w.type === 'adjective' || w.type === 'adverb') {
    if (w.comparative) options.push({ form: 'comparative', label: 'Komparativ', answer: w.comparative });
    if (w.superlative) options.push({ form: 'superlative', label: 'Superlativ', answer: w.superlative });
  }
  if (!options.length) return null;
  const o = options[Math.floor(Math.random() * options.length)];
  return { kind: 'typing', form: o.form, word: w, prompt: o.label, cue: w.word, answer: o.answer, explain: `${w.word} → ${o.answer}` };
}

const PREPOSITIONS = ['an', 'auf', 'aus', 'bei', 'für', 'gegen', 'in', 'mit', 'nach', 'über', 'um', 'unter', 'von', 'vor', 'zu'];
function makePrepositionExercise(w) {
  const correct = String(w.preposition).trim().split(/[\s+/]/)[0].toLowerCase();
  if (!PREPOSITIONS.includes(correct)) return null;
  const distractors = shuffle(PREPOSITIONS.filter(p => p !== correct)).slice(0, 3);
  return {
    kind: 'preposition', word: w, prompt: 'Welche Präposition?', cue: `${w.word} ___ …`,
    options: shuffle([correct, ...distractors]), answer: correct, explain: `${w.word} ${w.preposition}`,
  };
}

const chance = p => Math.random() < p;

/** Chooses an exercise that fits the word and how well it is known. */
export function makeExercise(w) {
  const stage = Number(w.stage) || 0;
  const attempts = [];
  if (w.type === 'noun') {
    // declension exercises only once the article has been right 3 times in a row
    const articleKnown = (Number(w.articleStreak) || 0) >= 3 && stage >= 2;
    if (!articleKnown) {
      attempts.push(chance(0.85) ? makeArticleExercise : makeMeaningExercise, makeArticleExercise);
    } else {
      const r = Math.random();
      if (r < 0.45) attempts.push(makeCaseExercise);
      else if (r < 0.6) attempts.push(makeArticleExercise);
      else if (r < 0.75) attempts.push(makePluralExercise);
      else if (r < 0.9) attempts.push(makeRecallExercise);
      else attempts.push(makeMeaningExercise);
      attempts.push(makeCaseExercise, makeArticleExercise);
    }
  } else {
    const r = Math.random();
    if (stage < 2) attempts.push(makeMeaningExercise);
    else if (stage < 4) attempts.push(r < 0.45 ? makeRecallExercise : r < 0.7 ? makeFormExercise : makeMeaningExercise);
    else attempts.push(r < 0.4 ? makeRecallExercise : r < 0.8 ? makeFormExercise : makeMeaningExercise);
    attempts.push(makeRecallExercise, makeMeaningExercise, makeFlashcard);
  }
  for (const make of attempts) {
    const exercise = make(w);
    if (exercise) return exercise;
  }
  return makeFlashcard(w);
}

// ---------------- Grading ----------------

const stripPronoun = s => s.replace(/^(er|sie|es)\s+/, '');
const stripAuxiliary = s => stripPronoun(s).replace(/^(hat|ist)\s+/, '');
const stripAm = s => s.replace(/^am\s+/, '');

/** Grades a typed answer. Returns { correct, note }. */
export function checkTyped(exercise, input) {
  const given = answerKey(input), expected = answerKey(exercise.answer);
  if (!given) return { correct: false, note: '' };

  if (exercise.kind === 'recall') {
    if (given === expected) return { correct: true };
    const w = exercise.word;
    if (w.type === 'noun') {
      const bare = answerKey(w.word);
      const parts = given.split(' ');
      if (parts.length === 1 && given === bare) return { correct: false, note: `Wort richtig – aber der Artikel fehlt: ${w.article}` };
      if (parts.length >= 2 && parts.slice(1).join(' ') === bare) return { correct: false, note: `Wort richtig – der Artikel ist „${w.article}“` };
      return { correct: false };
    }
    return { correct: given.replace(/^sich\s+/, '') === expected.replace(/^sich\s+/, '') };
  }

  if (exercise.kind === 'typing') {
    if (given === expected) return { correct: true };
    if (exercise.prefix && given.replace(/^die\s+/, '') === expected) return { correct: true };
    if (exercise.form === 'perfect' || exercise.form === 'preterite') {
      // tolerate the pronoun and "sich"; the auxiliary must match when it is stored
      const withoutSich = x => stripPronoun(x).replace(/\bsich\s+/g, '').trim();
      const a = withoutSich(given), e = withoutSich(expected);
      if (a === e) return { correct: true };
      if (stripAuxiliary(a) === stripAuxiliary(e)) {
        return /^(hat|ist)\s/.test(e) ? { correct: false, note: `Achte auf das Hilfsverb: ${exercise.answer}` } : { correct: true };
      }
    }
    if (exercise.form === 'superlative' && stripAm(given) === stripAm(expected)) return { correct: true };
    return { correct: false };
  }
  return { correct: given === expected };
}

/** Updates the learning progress after an answer. */
export function record(exercise, correct) {
  const w = store.getWord(exercise.word.id);
  if (!w) return;
  let stage = Number(w.stage) || 0;
  let articleStreak = Number(w.articleStreak) || 0;
  if (correct) {
    stage = Math.min(MAX_STAGE, stage + 1);
    if (exercise.kind === 'article' || exercise.kind === 'case') articleStreak += 1;
  } else {
    stage = Math.max(0, stage - (exercise.kind === 'case' ? 1 : 2));
    if (exercise.kind === 'article') { articleStreak = 0; stage = Math.min(stage, 1); }
    if (exercise.kind === 'recall' && w.type === 'noun') articleStreak = 0;
  }
  store.updateProgress(w.id, {
    stage, articleStreak,
    correct: (Number(w.correct) || 0) + (correct ? 1 : 0),
    wrong: (Number(w.wrong) || 0) + (correct ? 0 : 1),
    lastPracticed: new Date().toISOString(),
  });
}

const STAGE_LABEL = ['Neu', 'Gesehen', 'Bekannt', 'Gefestigt', 'Sicher', 'Gemeistert'];
export function stageLabel(w) {
  return STAGE_LABEL[Number(w.stage) || 0] || STAGE_LABEL[0];
}
