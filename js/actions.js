// Adding a word with the duplicate check – used by the dictionary and by the form.
import * as store from './store.js';
import { duplicateDialog } from './ui.js';

export const CONTENT_FIELDS = ['type', 'level', 'word', 'article', 'plural', 'genitive', 'translation', 'definition', 'example',
  'present', 'preterite', 'perfect', 'preposition', 'comparative', 'superlative', 'note', 'forms'];

function contentOf(w) {
  const o = {};
  CONTENT_FIELDS.forEach(k => { o[k] = w[k] ?? (k === 'forms' ? null : ''); });
  return o;
}

/** Resolves to { status: 'added' | 'replaced' | 'recreated' | 'cancelled', id } */
export async function addWord(partial) {
  const word = store.blankWord(contentOf(partial));
  const duplicates = store.findDuplicates(word);
  if (!duplicates.length) {
    store.saveWord(word);
    return { status: 'added', id: word.id };
  }
  const existing = duplicates[0];
  const choice = await duplicateDialog(word, existing);
  if (choice === 'replace') {
    // new content, but the learning progress of the existing entry stays
    store.saveWord({ ...existing, ...contentOf(word), id: existing.id });
    return { status: 'replaced', id: existing.id };
  }
  if (choice === 'recreate') {
    store.deleteWord(existing.id);
    store.saveWord(word);
    return { status: 'recreated', id: word.id };
  }
  return { status: 'cancelled', id: existing.id };
}

export const STATUS_MESSAGE = {
  added: 'Zum Wortschatz hinzugefügt',
  replaced: 'Eintrag ersetzt – Lernstand behalten',
  recreated: 'Neu angelegt, alter Eintrag gelöscht',
  cancelled: 'Nicht hinzugefügt',
};
