// Entry point: router, tab bar, floating "add" button, service worker.
import * as store from './store.js';
import * as api from './api.js';
import { ICONS } from './util.js';
import homeView from './views/home.js';
import wordsView from './views/words.js';
import wordView from './views/word.js';
import practiceView from './views/practice.js';
import lookupView from './views/lookup.js';
import editView from './views/edit.js';
import settingsView from './views/settings.js';

const routes = [
  [/^#?\/?$/, homeView],
  [/^#\/words$/, wordsView],
  [/^#\/word\/([^/?]+)$/, wordView],
  [/^#\/practice$/, practiceView],
  [/^#\/lookup(?:\?(.*))?$/, lookupView],
  [/^#\/edit\/([^/?]+)$/, editView],
  [/^#\/settings$/, settingsView],
];

let cleanup = null;

function render() {
  const hash = location.hash || '#/';
  let view = homeView, params = [];
  for (const [pattern, candidate] of routes) {
    const m = hash.match(pattern);
    if (m) { view = candidate; params = m.slice(1).map(p => p && decodeURIComponent(p)); break; }
  }
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const root = document.getElementById('view');
  root.className = view.tab ? '' : 'no-tabs';
  root.innerHTML = '';
  root.style.animation = 'none'; void root.offsetHeight; root.style.animation = ''; // restart the fade-in
  document.body.classList.toggle('hide-tabs', !view.tab);
  document.body.classList.toggle('hide-fab', !view.fab);
  document.querySelectorAll('#tabbar a').forEach(a => {
    if (a.dataset.tab === view.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  cleanup = view.render(root, params) || null;
  window.scrollTo(0, 0);
}

function renderShell() {
  document.getElementById('tabbar').innerHTML = `<div class="inner">
    <a href="#/" data-tab="home">${ICONS.home}Heute</a>
    <a href="#/words" data-tab="words">${ICONS.book}Wörter</a>
    <a href="#/practice" data-tab="practice">${ICONS.cards}Üben</a>
  </div>`;
  const fab = document.getElementById('fab');
  fab.innerHTML = ICONS.plus;
  fab.onclick = () => { location.hash = '#/lookup'; };
}

/** Setup via link: …/index.html?api=URL&secret=SECRET (e.g. sent from the laptop to the iPhone). */
function configureFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get('api') && params.get('secret')) {
    api.setConfig({ url: params.get('api'), secret: params.get('secret') });
    history.replaceState(null, '', location.pathname + location.hash); // remove the secret from the address bar
  }
}

function boot() {
  store.load();
  configureFromUrl();
  renderShell();
  window.addEventListener('hashchange', render);
  render();
  api.startAutoSync();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Service worker', e));
  }
}

boot();
