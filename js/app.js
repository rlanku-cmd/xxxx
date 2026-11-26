// Point d'entrée : routeur, navigation, actions communes, thème, service worker.
import { createStore } from './store.js';
import { todayISO, nowHHMM } from './dates.js';
import { icon, esc, taskDialog, eventDialog, openDialog, toast } from './ui.js';
import { startReminderLoop } from './notify.js';
import { ARTIFACT_MODE, currentHash, go, onRouteChange } from './route.js';
import { createCloudSync } from './cloud.js';
import * as Today from './views/today.js';
import * as Agenda from './views/agenda.js';
import * as Tasks from './views/tasks.js';
import * as Courses from './views/courses.js';
import * as Stats from './views/stats.js';
import * as Review from './views/review.js';
import * as Settings from './views/settings.js';

const store = createStore();
window.__planner = store; // utile pour le débogage et les tests

const ROUTES = {
  today: { view: Today, label: "Aujourd'hui", icon: 'sun' },
  agenda: { view: Agenda, label: 'Agenda', icon: 'cal' },
  tasks: { view: Tasks, label: 'Tâches', icon: 'tasks' },
  courses: { view: Courses, label: 'Cours', icon: 'book' },
  stats: { view: Stats, label: 'Statistiques', icon: 'chart', desk: true },
  review: { view: Review, label: 'Bilan', icon: 'review', desk: true },
  settings: { view: Settings, label: 'Réglages', icon: 'gear', desk: true },
  more: { view: { render: renderMore }, label: 'Plus', icon: 'more', mob: true },
};

function renderMore() {
  return `<div class="page-head"><h1>Plus</h1></div><div class="stack">
    ${['stats', 'review', 'settings'].map((k) => `<a class="card row" href="#/${k}" style="text-decoration:none;color:inherit">${icon(ROUTES[k].icon)}<b>${ROUTES[k].label}</b><span class="spacer"></span>${icon('right')}</a>`).join('')}</div>`;
}

function parseHash() {
  const h = currentHash().replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  const name = ROUTES[path] ? path : 'today';
  return { name, params };
}

const mq = matchMedia('(max-width: 899px)');
const ctx = {
  store, occs: new Map(), params: {}, today: todayISO(), now: nowHHMM(), isMobile: mq.matches,
  nav(hash, replace = false) { go(hash, replace); },
  sync: { mode: ARTIFACT_MODE ? 'connecting' : 'local' },
};

const nav = document.getElementById('nav');
const main = document.getElementById('main');
let lastRoute = '';

function renderNav(active) {
  const activeKey = ['stats', 'review', 'settings'].includes(active) && ctx.isMobile ? 'more' : active;
  nav.innerHTML = `<div class="brand">Planner</div>` + Object.entries(ROUTES).map(([k, r]) =>
    `<a href="#/${k}" class="${k === activeKey ? 'active' : ''} ${r.desk ? 'desk-only' : ''} ${r.mob ? 'mob-only' : ''}" ${k === activeKey ? 'aria-current="page"' : ''}>${icon(r.icon)}<span>${r.label}</span></a>`).join('');
}

function applyTheme() {
  const t = store.state.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

function render() {
  const { name, params } = parseHash();
  const routeKey = currentHash();
  ctx.params = params;
  ctx.today = todayISO();
  ctx.now = nowHHMM();
  ctx.isMobile = mq.matches;
  ctx.occs = new Map();
  ctx.keepScroll = routeKey === lastRoute ? ctx.agendaScroll : null;
  const sameRoute = routeKey === lastRoute;
  const y = window.scrollY;
  lastRoute = routeKey;
  applyTheme();
  renderNav(name);
  const view = ROUTES[name].view;
  try {
    main.innerHTML = view.render(ctx);
    if (view.bind) view.bind(main, ctx);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="alert bad"><b>Oups, une erreur d'affichage.</b><br>${esc(e.message)}</div>`;
  }
  document.title = `${ROUTES[name].label} · Planner`;
  if (sameRoute) window.scrollTo(0, y); else window.scrollTo(0, 0);
  const fab = document.getElementById('fab');
  fab.hidden = !['today', 'agenda', 'tasks', 'courses'].includes(name);
  fab.setAttribute('aria-label', name === 'agenda' ? 'Nouvelle activité' : 'Nouvelle tâche');
}

// ---------- Actions communes (délégation) ----------
main.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !main.contains(el)) return;
  const a = el.dataset.action;
  if (a === 'toggle-task') {
    const t = store.state.tasks.find((x) => x.id === el.dataset.id);
    store.toggleTask(el.dataset.id);
    if (t && !t.done) toast(t.recurrence ? 'Validée ✓ — prochaine occurrence créée' : 'Tâche validée ✓');
  } else if (a === 'edit-task') {
    const t = store.state.tasks.find((x) => x.id === el.dataset.id);
    if (t) taskDialog(store, t);
  } else if (a === 'new-task') {
    taskDialog(store, null, { courseId: el.dataset.course || (ctx.params.course || ''), due: ctx.today });
  } else if (a === 'att') {
    const cur = store.state.attendance[el.dataset.key];
    const status = cur && cur.status === el.dataset.status ? null : el.dataset.status;
    store.setAttendance(el.dataset.key, { status });
  } else if (a === 'justif') {
    justifDialog(el.dataset.key);
  } else if (a === 'edit-occ') {
    const o = ctx.occs.get(el.dataset.occ);
    if (o) eventDialog(store, o);
  }
});

async function justifDialog(key) {
  const a = store.state.attendance[key] || {};
  const r = await openDialog({
    title: 'Justificatif d’absence',
    body: `<div class="fields">
      <label class="field"><span>Statut</span><select name="justif">
        <option value="a_fournir" ${a.justif === 'a_fournir' || !a.justif ? 'selected' : ''}>À fournir</option>
        <option value="fourni" ${a.justif === 'fourni' ? 'selected' : ''}>Remis à l'école</option>
        <option value="non_requis" ${a.justif === 'non_requis' ? 'selected' : ''}>Pas de justificatif</option></select></label>
      <label class="field"><span>Date de remise</span><input type="date" name="justifDate" value="${esc(a.justifDate || '')}"></label>
      <label class="field"><span>Motif / note (certificat médical…)</span><input type="text" name="justifNote" value="${esc(a.justifNote || '')}"></label></div>`,
    buttons: [{ label: 'Annuler', value: 'cancel' }, { label: 'Enregistrer', value: 'save', cls: 'primary' }],
  });
  if (!r) return;
  const d = r.data;
  store.setAttendance(key, { justif: d.justif, justifDate: d.justif === 'fourni' ? (d.justifDate || todayISO()) : d.justifDate, justifNote: d.justifNote });
  toast('Justificatif mis à jour');
}

document.getElementById('fab').addEventListener('click', () => {
  const { name } = parseHash();
  if (name === 'agenda') eventDialog(store, null, { date: ctx.params.d || ctx.today });
  else taskDialog(store, null, { due: ctx.today, courseId: ctx.params.id || ctx.params.course || '' });
});

// Toute modification des données met à jour la vue affichée (même source de vérité partout)
store.subscribe(() => render());
onRouteChange(render);
// Liens internes (#/page) : passent par le routeur (indispensable en mode page Claude)
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
mq.addEventListener('change', render);
// Une autre fenêtre/onglet a modifié les données
window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('planner.data')) store.reload(); });
// Rafraîchir l'heure courante chaque minute (sauf pendant une saisie)
setInterval(() => {
  if (document.querySelector('dialog[open]') || document.querySelector('.ev.ghost')) return;
  const ae = document.activeElement;
  if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
  if (nowHHMM() !== ctx.now || todayISO() !== ctx.today) render();
}, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();

// ---------- Mode page Claude : synchronisation entre appareils ----------
export function setSyncStatus(mode, err) {
  ctx.sync = { mode, error: err ? (err.code || err.message || String(err)) : null };
  const el = document.getElementById('sync-status');
  if (el) el.textContent = syncLabel();
}
export function syncLabel() {
  const m = ctx.sync.mode;
  return { local: 'Données enregistrées sur cet appareil uniquement.', connecting: 'Connexion à ta sauvegarde en ligne…',
    saving: 'Enregistrement en ligne…', synced: 'Synchronisé : tes données sont sauvegardées et identiques sur iPhone et ordinateur.',
    error: `Synchronisation impossible pour l\u2019instant (${ctx.sync.error}). Tes données restent sur cet appareil.` }[m] || '';
}
ctx.syncLabel = syncLabel;

async function autoImportSchedule() {
  // Charge (ou complète) l'horaire publié avec la page privée : n'ajoute que les nouveautés
  // (séances, matières, tâches) et ne remet jamais ce que tu as supprimé.
  try {
    const r = await fetch('mon-horaire.json', { cache: 'no-store' });
    if (!r.ok) return;
    const added = store.importSchedule(await r.json());
    if (added.events) toast(`Horaire chargé : ${added.events} séances`);
    else if (added.tasks) toast(`${added.tasks} nouvelle(s) tâche(s) ajoutée(s)`);
  } catch { /* pas de fichier : rien à faire */ }
}

if (ARTIFACT_MODE) {
  (async () => {
    const cl = window.claude && window.claude.use ? window.claude : null;
    const [db, user] = cl ? await Promise.all([cl.use('db'), cl.use('user')]) : [null, null];
    const uid = user ? await user.id() : null;
    if (!db || !uid) { setSyncStatus('local'); await autoImportSchedule(); return; }
    const ref = db.doc(`data/users/${uid}/planner`);
    const loadTimer = setTimeout(() => { if (ctx.sync.mode === 'connecting') setSyncStatus('error', { code: 'pas de réponse' }); }, 10000);
    let merged = false;
    createCloudSync({ store, ref, onStatus: (m, e) => {
      if (m !== 'connecting') clearTimeout(loadTimer);
      setSyncStatus(m, e);
      // Une fois les données en ligne reçues, compléter avec le fichier d'horaire (une fois par ouverture)
      if (m === 'synced' && !merged) { merged = true; autoImportSchedule(); }
    } });
  })();
}

// ---------- PWA ----------
if (!ARTIFACT_MODE && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (!ARTIFACT_MODE) startReminderLoop(() => store.state);
