// Connection to the Google Sheet (Apps Script web app) and synchronisation.
import * as store from './store.js';
import { debounce } from './util.js';

const CONFIG_KEY = 'wortstube.api.v1';

/** { url, secret } – the secret must match SECRET in Code.gs. */
export function config() {
  try { return JSON.parse(localStorage.getItem(CONFIG_KEY)) || { url: '', secret: '' }; }
  catch { return { url: '', secret: '' }; }
}
export function setConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: (cfg.url || '').trim(), secret: (cfg.secret || '').trim() }));
  emitStatus();
}
export const isConfigured = () => { const c = config(); return !!(c.url && c.secret); };

// ---------- Status for the UI ----------
let status = 'idle';     // idle | syncing | error | offline | local
let lastError = '';
const statusListeners = new Set();
export function onStatus(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); }
function setStatus(s, err = '') { status = s; lastError = err; emitStatus(); }
function emitStatus() { statusListeners.forEach(fn => fn(getStatus())); }
export function getStatus() {
  let s = status;
  if (!isConfigured()) s = 'local';
  else if (!navigator.onLine && s !== 'syncing') s = 'offline';
  return { status: s, error: lastError, pending: store.pendingCount(), lastSync: store.lastSync() };
}

// ---------- Requests ----------
async function call(action, data = {}, timeoutMs = 25000) {
  const { url, secret } = config();
  if (!url || !secret) throw new Error('Keine Verbindung eingerichtet');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // text/plain avoids the CORS preflight that Apps Script does not answer
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, action, ...data }),
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Server antwortet mit ${res.status}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Unbekannter Fehler');
    return json;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Zeitüberschreitung');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function ping() {
  return call('ping', {}, 15000);
}

let running = null;
export function sync() {
  if (running) return running;
  if (!isConfigured()) { setStatus('local'); return Promise.resolve(false); }
  if (!navigator.onLine) { setStatus('offline'); return Promise.resolve(false); }
  running = (async () => {
    setStatus('syncing');
    const sent = { ...store.getQueue() };
    try {
      const res = await call('sync', { ops: Object.values(sent) }, 45000);
      store.applyServer(res.words || [], res.settings || null, sent);
      setStatus('idle');
      return true;
    } catch (e) {
      console.warn('Sync failed:', e);
      setStatus(navigator.onLine ? 'error' : 'offline', e.message);
      return false;
    } finally {
      running = null;
    }
  })();
  return running;
}

export const scheduleSync = debounce(() => { if (store.pendingCount() > 0) sync(); }, 2500);

export function startAutoSync() {
  store.subscribe(reason => {
    emitStatus();
    if (reason !== 'sync') scheduleSync();
  });
  window.addEventListener('online', () => { emitStatus(); sync(); });
  window.addEventListener('offline', () => emitStatus());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sync();
  });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 5 * 60 * 1000);
  sync();
}

/** Dictionary: a word in any language → German candidates with grammar. */
export function lookup(query) {
  return call('lookup', { query }, 30000);
}
