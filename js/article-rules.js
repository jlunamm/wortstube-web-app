// Article rules – help to understand articles instead of only memorising them.

const RULES = [
  // [ending, article, how reliable: 'immer' (always) | 'meist' (mostly)] – the last value is shown in the UI
  ['ung', 'die', 'immer'], ['heit', 'die', 'immer'], ['keit', 'die', 'immer'], ['schaft', 'die', 'immer'],
  ['ion', 'die', 'meist'], ['tät', 'die', 'immer'], ['ik', 'die', 'meist'], ['ur', 'die', 'meist'],
  ['ei', 'die', 'meist'], ['enz', 'die', 'immer'], ['anz', 'die', 'immer'], ['ie', 'die', 'meist'],
  ['thek', 'die', 'immer'], ['ade', 'die', 'meist'], ['age', 'die', 'meist'], ['itis', 'die', 'immer'],
  ['chen', 'das', 'immer'], ['lein', 'das', 'immer'], ['ment', 'das', 'meist'], ['um', 'das', 'meist'],
  ['tum', 'das', 'meist'], ['ma', 'das', 'meist'], ['nis', 'das', 'meist'], ['o', 'das', 'meist'],
  ['ling', 'der', 'immer'], ['ismus', 'der', 'immer'], ['or', 'der', 'meist'], ['ig', 'der', 'meist'],
  ['ich', 'der', 'meist'], ['ist', 'der', 'immer'], ['ant', 'der', 'meist'], ['eur', 'der', 'immer'],
  ['ast', 'der', 'meist'], ['ner', 'der', 'meist'],
];

/** Returns { html, isException } or null. */
export function articleHint(w) {
  if (w.type !== 'noun' || !w.article || !w.word) return null;
  const word = w.word.trim();
  const lower = word.toLowerCase();
  // longest matching ending first
  const rule = RULES.filter(([end]) => lower.endsWith(end) && lower.length > end.length + 1)
    .sort((a, b) => b[0].length - a[0].length)[0];
  if (rule) {
    const [ending, article, how] = rule;
    if (article === w.article) {
      return { html: `Wörter auf -${ending} sind ${how} <b class="art art-${article}">${article}</b>.`, isException: false };
    }
    return { html: `Achtung, Ausnahme: Wörter auf -${ending} sind ${how === 'immer' ? 'fast immer' : 'meist'} <b class="art art-${article}">${article}</b> – dieses ist <b class="art art-${w.article}">${w.article}</b>.`, isException: true };
  }
  if (/^Ge.+e$/.test(word) && w.article === 'das') {
    return { html: 'Kollektivbildungen mit Ge-…-e sind meist <b class="art art-das">das</b> (das Gebirge, das Gemüse).', isException: false };
  }
  return null;
}
