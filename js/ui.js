// Shared UI building blocks: toast, bottom sheets, dialogs, chips.
import { esc, wordPlain, wordTitle, TYPE_LABEL } from './util.js';

let toastTimer;
export function toast(msg, action) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action) el.querySelector('button').onclick = () => { el.classList.remove('show'); action.run(); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 4500 : 2400);
}

/** Opens a bottom sheet. Returns { el, close }. */
export function openSheet(html, { onClose, label = 'Dialog' } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  backdrop.innerHTML = `<section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="handle"></div>${html}</section>`;
  document.body.appendChild(backdrop);
  const close = (value) => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    onClose && onClose(value);
  };
  const onKey = e => { if (e.key === 'Escape') close(null); };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(null); });
  return { el: backdrop.querySelector('.sheet'), close };
}

export function confirmDialog({ title, text = '', confirm = 'OK', cancel = 'Abbrechen', danger = false }) {
  return new Promise(resolve => {
    const { el, close } = openSheet(`
      <h2 class="h2">${esc(title)}</h2>
      ${text ? `<p class="muted small" style="margin:0;line-height:1.5">${esc(text)}</p>` : ''}
      <div class="stack">
        <button type="button" class="btn block ${danger ? 'primary' : 'dark'}" data-ok>${esc(confirm)}</button>
        <button type="button" class="btn block" data-cancel>${esc(cancel)}</button>
      </div>`, { onClose: v => resolve(!!v), label: title });
    el.querySelector('[data-ok]').onclick = () => close(true);
    el.querySelector('[data-cancel]').onclick = () => close(false);
  });
}

const COMPARE_FIELDS = [
  ['type', 'Wortart'], ['article', 'Artikel'], ['plural', 'Plural'], ['translation', 'Bedeutung'],
  ['level', 'Niveau'], ['preterite', 'Präteritum'], ['perfect', 'Perfekt'], ['preposition', 'Präposition'],
  ['comparative', 'Komparativ'], ['superlative', 'Superlativ'], ['example', 'Beispiel'],
];

/**
 * A duplicate was found: shows both entries side by side.
 * Resolves to 'replace' | 'cancel' | 'recreate' | null
 */
export function duplicateDialog(incoming, existing) {
  return new Promise(resolve => {
    const show = (k, v) => k === 'type' ? (TYPE_LABEL[v] || v) : v;
    const rows = COMPARE_FIELDS
      .filter(([k]) => (incoming[k] || existing[k]))
      .map(([k, label]) => {
        const a = show(k, existing[k]) || '—', b = show(k, incoming[k]) || '—';
        const differs = String(a) !== String(b);
        return `<span class="k">${label}</span><span>${esc(a)}</span><span class="${differs ? 'diff' : ''}">${esc(b)}</span>`;
      }).join('');
    const stage = Number(existing.stage) || 0;
    const choices = [
      ['replace', 'Ersetzen', `Neue Angaben übernehmen – Lernstand bleibt (${stage}/5)`],
      ['cancel', 'Nicht hinzufügen', 'Alles bleibt, wie es ist'],
      ['recreate', 'Neu anlegen, altes löschen', 'Lernstand beginnt wieder bei null'],
    ];
    let picked = 'replace';
    const { el, close } = openSheet(`
      <div class="stack" style="gap:4px">
        <h2 class="h2" style="font-size:25px">${wordTitle(existing)} ist schon da</h2>
        <p class="muted small" style="margin:0">Vergleiche beide Einträge und entscheide.</p>
      </div>
      <div class="cmp">
        <span class="h"></span><span class="h">Vorhanden</span><span class="h" style="color:var(--accent)">Neu</span>
        ${rows}
      </div>
      <div class="stack" role="radiogroup" aria-label="Was möchtest du tun?">
        ${choices.map(([v, title, sub]) => `<button type="button" role="radio" class="radio ${v === picked ? 'on' : ''}" data-v="${v}" aria-checked="${v === picked}"><span class="ring"></span><span class="tx"><b>${title}</b><small>${esc(sub)}</small></span></button>`).join('')}
      </div>
      <button type="button" class="btn dark block" data-ok>Bestätigen</button>`,
    { onClose: v => resolve(v), label: `${wordPlain(existing)} ist schon vorhanden` });
    el.querySelectorAll('.radio').forEach(b => b.onclick = () => {
      picked = b.dataset.v;
      el.querySelectorAll('.radio').forEach(x => { const on = x.dataset.v === picked; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    });
    el.querySelector('[data-ok]').onclick = () => close(picked);
  });
}

/** Multi-select chips. An empty selection means "all". */
export function chipsHtml(items, selected, group, allLabel = 'Alle') {
  const sel = new Set(selected);
  return `<div class="chips" role="group" data-group="${group}">
    <button type="button" class="chip ${sel.size === 0 ? 'on' : ''}" data-chip="" aria-pressed="${sel.size === 0}">${allLabel}</button>
    ${items.map(([v, l]) => `<button type="button" class="chip ${sel.has(v) ? 'on' : ''}" data-chip="${esc(v)}" aria-pressed="${sel.has(v)}">${esc(l)}</button>`).join('')}
  </div>`;
}

/** Returns the selection after clicking a chip. */
export function toggleChip(selected, value) {
  if (!value) return [];
  const s = new Set(selected);
  s.has(value) ? s.delete(value) : s.add(value);
  return Array.from(s);
}

/** Four dots showing the learning stage (0–5). */
export function dotsHtml(stage, big = false) {
  const filled = Math.round((Number(stage) || 0) * 4 / 5);
  return `<span class="dots ${big ? 'big' : ''}" aria-label="Lernstand ${Number(stage) || 0} von 5">${[0, 1, 2, 3].map(i => `<i class="${i < filled ? 'on' : ''}"></i>`).join('')}</span>`;
}
