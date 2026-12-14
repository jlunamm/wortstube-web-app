// Small building blocks shared by several views.
import * as api from '../api.js';
import { ICONS, relTime } from '../util.js';

const PRACTICE_FILTER_KEY = 'wortstube.practiceFilter.v1';

/** { levels: [], types: [] } – empty means all. */
export function getPracticeFilter() {
  try { return JSON.parse(localStorage.getItem(PRACTICE_FILTER_KEY)) || { levels: [], types: [] }; }
  catch { return { levels: [], types: [] }; }
}
export function setPracticeFilter(filter) {
  localStorage.setItem(PRACTICE_FILTER_KEY, JSON.stringify({ levels: filter.levels || [], types: filter.types || [] }));
}

function syncLabel(s) {
  const waiting = n => `${n} Änderung${n === 1 ? '' : 'en'} warten`;
  switch (s.status) {
    case 'local': return { icon: ICONS.cloudOff, text: 'Nur auf diesem Gerät', warn: false };
    case 'offline': return { icon: ICONS.cloudOff, text: s.pending ? `Offline · ${waiting(s.pending)}` : 'Offline', warn: false };
    case 'syncing': return { icon: ICONS.cloud, text: 'Synchronisiere …', warn: false };
    case 'error': return { icon: ICONS.cloudOff, text: `Sync-Fehler – ${s.error || 'erneut versuchen'}`, warn: true };
    default: return { icon: ICONS.cloud, text: s.pending ? waiting(s.pending) : `Synchronisiert ${relTime(s.lastSync)}`, warn: false };
  }
}

/** Renders the sync status line into `el`. Returns an unsubscribe function. */
export function mountSyncLine(el) {
  const paint = s => {
    const label = syncLabel(s);
    el.innerHTML = `<button type="button" class="sync ${label.warn ? 'warn' : ''}">${label.icon}<span>${label.text}</span></button>`;
    el.querySelector('button').onclick = () => {
      if (s.status === 'local') location.hash = '#/settings';
      else api.sync();
    };
  };
  paint(api.getStatus());
  return api.onStatus(paint);
}
