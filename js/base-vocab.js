// Loads the base vocabulary (data/base-vocabulary.json) without creating duplicates.
import * as store from './store.js';

export async function loadBaseVocabulary() {
  const res = await fetch('./data/base-vocabulary.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Datei nicht gefunden');
  const list = await res.json();
  const fresh = [];
  for (const item of list) {
    const w = store.blankWord(item);
    const alreadyQueued = fresh.some(n => n.word === w.word && n.type === w.type && n.article === w.article);
    if (!alreadyQueued && store.findDuplicates(w).length === 0) fresh.push(w);
  }
  if (fresh.length) store.saveWords(fresh);
  return fresh.length;
}
