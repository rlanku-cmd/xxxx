// Composants d'interface partagés : échappement, icônes, boîtes de dialogue, toasts, formulaires.
import { todayISO, fmtLong, isoWeekday, daysBetween, addDays } from './dates.js';
import { describeRecurrence } from './recurrence.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const P = {
  today: '<path d="M4 7h16M4 7v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7M4 7l1-3h14l1 3M9 12h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  review: '<path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8L12 3z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  flag: '<path d="M5 21V4h11l-1.5 4L16 12H5"/>',
  fire: '<path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.5-6-4-8-.5 2-1.5 3-3 3 0-3-1-5.5-3-8-.5 4-4 6.5-4 11 0 5 3 9 7 9z"/>',
};
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// ---------- Toast ----------
let toastTimer;
export function toast(msg, ms = 2400) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// ---------- Dialogues ----------
// openDialog({ title, body (html), buttons: [{label, value, cls, left}], onOpen(dlg) })
// Renvoie une promesse résolue avec { value, form: FormData-like objet } ou null si annulé.
export function openDialog({ title, body, buttons = [], onOpen, submitValue = 'save' }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<form class="dlg" method="dialog" novalidate>
      <header><h2>${esc(title)}</h2><button type="button" class="btn ghost icon" data-close aria-label="Fermer">${icon('close')}</button></header>
      <div class="body">${body}</div>
      ${buttons.length ? `<footer>${buttons.map((b) => `<button type="${b.value === submitValue ? 'submit' : 'button'}" class="btn ${b.cls || ''} ${b.left ? 'left' : ''}" data-value="${esc(b.value)}">${esc(b.label)}</button>`).join('')}</footer>` : ''}
    </form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      const data = val ? readForm(form) : null;
      dlg.close();
      dlg.remove();
      resolve(val ? { value: val, data, dlg } : null);
    };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    dlg.querySelector('[data-close]').addEventListener('click', () => finish(null));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) finish(null); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = form.dataset.validate && dlg._validate ? dlg._validate(readForm(form)) : null;
      if (err) { toast(err); return; }
      finish(submitValue);
    });
    form.querySelectorAll('footer button[type=button]').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.value;
      if (v === 'cancel') finish(null); else finish(v);
    }));
    dlg._finish = finish;
    dlg.showModal();
    if (onOpen) onOpen(dlg);
  });
}

export function readForm(form) {
  const out = {};
  for (const el of form.querySelectorAll('[name]')) {
    if (el.type === 'checkbox') {
      if (el.dataset.multi) { out[el.name] = out[el.name] || []; if (el.checked) out[el.name].push(el.value); }
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}

export async function confirmDialog(title, text, okLabel = 'Confirmer', danger = false) {
  const r = await openDialog({
    title, body: `<p>${esc(text)}</p>`,
    buttons: [{ label: 'Annuler', value: 'cancel' }, { label: okLabel, value: 'ok', cls: danger ? 'primary danger-bg' : 'primary' }],
  });
  return !!r;
}

export async function choiceDialog(title, text, choices) {
  const r = await openDialog({
    title, body: `<p>${esc(text)}</p>`,
    buttons: [{ label: 'Annuler', value: 'cancel' }, ...choices.map((c) => ({ label: c.label, value: c.value, cls: c.cls || '' }))],
  });
  return r ? r.value : null;
}

// ---------- Champs ----------
export function courseOptions(courses, selected, emptyLabel = '— Aucune —') {
  return `<option value="">${esc(emptyLabel)}</option>` + courses.filter((c) => c.status !== 'dispense' || c.id === selected).map((c) =>
    `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(c.short || c.name)}</option>`).join('');
}
const opt = (v, label, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;

// ---------- Formulaire de tâche ----------
export async function taskDialog(store, task = null, defaults = {}) {
  const t = { title: '', notes: '', courseId: '', due: '', dueTime: '', priority: 'moyenne', estimateMin: 30, recurrence: '', ...defaults, ...(task || {}) };
  const body = `<div class="fields">
    <label class="field"><span>Titre</span><input type="text" name="title" value="${esc(t.title)}" required placeholder="Ex. Réviser le chapitre 2" autocomplete="off"></label>
    <label class="field"><span>Matière</span><select name="courseId">${courseOptions(store.state.courses, t.courseId)}</select></label>
    <div class="two">
      <label class="field"><span>Échéance</span><input type="date" name="due" value="${esc(t.due || '')}"></label>
      <label class="field"><span>Heure (option.)</span><input type="time" name="dueTime" value="${esc(t.dueTime || '')}"></label>
    </div>
    <div class="three">
      <label class="field"><span>Priorité</span><select name="priority">${opt('haute', 'Haute', t.priority)}${opt('moyenne', 'Moyenne', t.priority)}${opt('basse', 'Basse', t.priority)}</select></label>
      <label class="field"><span>Durée (min)</span><input type="number" name="estimateMin" min="0" step="5" inputmode="numeric" value="${esc(t.estimateMin ?? '')}"></label>
      <label class="field"><span>Répéter</span><select name="recurrence">${opt('', 'Non', t.recurrence || '')}${opt('daily', 'Chaque jour', t.recurrence)}${opt('weekly', 'Chaque semaine', t.recurrence)}${opt('monthly', 'Chaque mois', t.recurrence)}</select></label>
    </div>
    <label class="field"><span>Notes</span><textarea name="notes" placeholder="Détails, pages, liens…">${esc(t.notes)}</textarea></label>
  </div>`;
  const buttons = [
    ...(task ? [{ label: 'Supprimer', value: 'delete', cls: 'danger', left: true }] : []),
    { label: 'Annuler', value: 'cancel' }, { label: task ? 'Enregistrer' : 'Ajouter', value: 'save', cls: 'primary' },
  ];
  const r = await openDialog({
    title: task ? 'Modifier la tâche' : 'Nouvelle tâche', body, buttons,
    onOpen: (dlg) => {
      dlg.querySelector('form').dataset.validate = '1';
      dlg._validate = (d) => (!d.title.trim() ? 'Donne un titre à la tâche.' : null);
      if (!task) setTimeout(() => dlg.querySelector('[name=title]').focus(), 50);
    },
  });
  if (!r) return null;
  if (r.value === 'delete') {
    store.deleteTask(task.id);
    toast('Tâche supprimée');
    return 'deleted';
  }
  const d = r.data;
  const patch = {
    title: d.title.trim(), courseId: d.courseId || null, due: d.due || null, dueTime: d.due ? d.dueTime : '',
    priority: d.priority, estimateMin: Number(d.estimateMin) || 0, recurrence: d.recurrence || null, notes: d.notes,
  };
  if (task) { store.updateTask(task.id, patch); toast('Tâche modifiée'); }
  else { store.addTask(patch); toast('Tâche ajoutée'); }
  return 'saved';
}

// ---------- Formulaire d'événement ----------
const KINDS = [['cours', 'Cours'], ['revision', 'Révision / étude'], ['perso', 'Personnel'], ['travail', 'Travail / job'], ['sport', 'Sport'], ['rdv', 'Rendez-vous'], ['autre', 'Autre']];
export const KIND_COLORS = { cours: '#5b6b7c', revision: '#b5726c', perso: '#d9a5a0', travail: '#b7791f', sport: '#2f8a4e', rdv: '#8a6d3b', autre: '#6b6760' };
export const kindLabel = (k) => (KINDS.find((x) => x[0] === k) || [, 'Autre'])[1];

export function eventColor(o, courses) {
  if (o.courseId) { const c = courses.find((x) => x.id === o.courseId); if (c) return c.color; }
  return KIND_COLORS[o.kind] || KIND_COLORS.autre;
}

export async function eventDialog(store, occ = null, defaults = {}) {
  const ev = occ ? store.state.events.find((e) => e.id === occ.eventId) : null;
  const base = { title: '', kind: 'perso', courseId: '', date: todayISO(), start: '18:00', end: '19:00', location: '', notes: '', recurrence: null, ...defaults, ...(occ || {}) };
  const r = (ev && ev.recurrence) || base.recurrence || null;
  const byDay = (r && r.byDay) || [isoWeekday(base.date)];
  const J = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const body = `<div class="fields">
    <label class="field"><span>Titre</span><input type="text" name="title" value="${esc(base.title)}" required autocomplete="off" placeholder="Ex. Salle de sport, job étudiant…"></label>
    <div class="two">
      <label class="field"><span>Type</span><select name="kind">${KINDS.map(([v, l]) => opt(v, l, base.kind)).join('')}</select></label>
      <label class="field"><span>Matière</span><select name="courseId">${courseOptions(store.state.courses, base.courseId)}</select></label>
    </div>
    <div class="three">
      <label class="field"><span>Date</span><input type="date" name="date" value="${esc(base.date)}" required></label>
      <label class="field"><span>Début</span><input type="time" name="start" value="${esc(base.start)}" required step="300"></label>
      <label class="field"><span>Fin</span><input type="time" name="end" value="${esc(base.end)}" required step="300"></label>
    </div>
    <label class="field"><span>Lieu</span><input type="text" name="location" value="${esc(base.location)}" autocomplete="off"></label>
    <div class="two">
      <label class="field"><span>Répétition</span><select name="freq">${opt('', 'Aucune', r ? r.freq : '')}${opt('daily', 'Quotidienne', r && r.freq)}${opt('weekly', 'Hebdomadaire', r && r.freq)}${opt('monthly', 'Mensuelle', r && r.freq)}</select></label>
      <label class="field rec-only"><span>Toutes les … (intervalle)</span><input type="number" name="interval" min="1" max="12" value="${esc((r && r.interval) || 1)}"></label>
    </div>
    <div class="field weekly-only"><span class="muted small" style="font-weight:600">Jours</span>
      <div class="days-pick">${J.map((l, i) => `<label><input type="checkbox" name="byDay" data-multi="1" value="${i + 1}" ${byDay.includes(i + 1) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    </div>
    <label class="field rec-only"><span>Jusqu'au (optionnel)</span><input type="date" name="until" value="${esc((r && r.until) || '')}"></label>
    <label class="field"><span>Notes</span><textarea name="notes">${esc(base.notes)}</textarea></label>
    ${occ && occ.recurring ? `<p class="small muted">${icon('repeat', 'sr-icon')} Série : ${esc(describeRecurrence(ev.recurrence))}</p>` : ''}
  </div>`;
  const buttons = [
    ...(occ ? [{ label: 'Supprimer', value: 'delete', cls: 'danger', left: true }] : []),
    { label: 'Annuler', value: 'cancel' }, { label: occ ? 'Enregistrer' : 'Ajouter', value: 'save', cls: 'primary' },
  ];
  const res = await openDialog({
    title: occ ? 'Modifier l’activité' : 'Nouvelle activité', body, buttons,
    onOpen: (dlg) => {
      const f = dlg.querySelector('form');
      f.dataset.validate = '1';
      dlg._validate = (d) => {
        if (!d.title.trim()) return 'Donne un titre.';
        if (!d.date) return 'Choisis une date.';
        if (!d.start || !d.end || d.end <= d.start) return 'L’heure de fin doit être après le début.';
        if (d.freq === 'weekly' && !d.byDay.length) return 'Choisis au moins un jour.';
        return null;
      };
      const sync = () => {
        const fr = f.freq.value;
        f.querySelectorAll('.rec-only').forEach((x) => { x.hidden = !fr; });
        f.querySelector('.weekly-only').hidden = fr !== 'weekly';
      };
      f.freq.addEventListener('change', sync);
      let daysTouched = false;
      f.querySelectorAll('[name=byDay]').forEach((c) => c.addEventListener('change', () => { daysTouched = true; }));
      f.date.addEventListener('change', () => {
        if (daysTouched || !f.date.value) return;
        const wd = isoWeekday(f.date.value);
        f.querySelectorAll('[name=byDay]').forEach((c) => { c.checked = Number(c.value) === wd; });
      });
      f.start.addEventListener('change', () => {
        // garder la durée quand on change le début
        const dur = (toM(base.end) - toM(base.start)) || 60;
        if (f.start.value) f.end.value = fromM(toM(f.start.value) + dur);
      });
      sync();
    },
  });
  if (!res) return null;
  if (res.value === 'delete') {
    let scope = 'all';
    if (occ.recurring) {
      scope = await choiceDialog('Supprimer une activité récurrente', 'Que veux-tu supprimer ?', [
        { label: 'Cette fois', value: 'one' }, { label: 'Celle-ci et les suivantes', value: 'future' }, { label: 'Toute la série', value: 'all', cls: 'danger' }]);
      if (!scope) return null;
    } else if (!(await confirmDialog('Supprimer', `Supprimer « ${occ.title} » ?`, 'Supprimer'))) return null;
    store.deleteEvent(occ.eventId, occ.origDate, scope);
    toast('Activité supprimée');
    return 'deleted';
  }
  const d = res.data;
  const recurrence = d.freq ? {
    freq: d.freq, interval: Math.max(1, Number(d.interval) || 1),
    byDay: d.freq === 'weekly' ? d.byDay.map(Number) : undefined, until: d.until || undefined,
  } : null;
  const fields = { title: d.title.trim(), kind: d.kind, courseId: d.courseId || null, location: d.location, notes: d.notes };
  if (!occ) {
    store.addEvent({ ...fields, date: d.date, start: d.start, end: d.end, recurrence });
    toast('Activité ajoutée');
    return 'saved';
  }
  if (occ.recurring) {
    const scope = await choiceDialog('Activité récurrente', 'Appliquer les modifications à…', [
      { label: 'Cette fois seulement', value: 'one' }, { label: 'Toute la série', value: 'all', cls: 'primary' }]);
    if (!scope) return null;
    if (scope === 'one') {
      store.moveEvent(occ.eventId, occ.origDate, { date: d.date, start: d.start, end: d.end, title: fields.title, location: fields.location, notes: fields.notes }, 'one');
    } else {
      // Toute la série : si la date a changé, on décale la série du même nombre de jours.
      const delta = daysBetween(occ.date, d.date);
      let rec = recurrence;
      if (rec && rec.freq === 'weekly' && delta && ev.recurrence.byDay && rec.byDay.join() === ev.recurrence.byDay.join())
        rec = { ...rec, byDay: [...new Set(rec.byDay.map((x) => ((x - 1 + delta) % 7 + 7) % 7 + 1))].sort() };
      if (rec && rec.until && delta) rec = { ...rec, until: addDays(rec.until, delta) };
      store.updateEvent(occ.eventId, {
        ...fields, start: d.start, end: d.end, recurrence: rec,
        date: rec ? addDays(ev.date, delta) : d.date, exceptions: delta || !rec ? {} : ev.exceptions,
      });
    }
  } else {
    store.updateEvent(occ.eventId, { ...fields, date: d.date, start: d.start, end: d.end, recurrence, exceptions: {} });
  }
  toast('Activité modifiée');
  return 'saved';
}
const toM = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const fromM = (m) => `${String(Math.min(23, Math.floor(m / 60))).padStart(2, '0')}:${String(m >= 1440 ? 59 : m % 60).padStart(2, '0')}`;

export function dueLabel(t, today) {
  if (!t.due) return '';
  const time = t.dueTime ? ` · ${t.dueTime}` : '';
  if (t.due === today) return `Aujourd'hui${time}`;
  const diff = Math.round((new Date(t.due) - new Date(today)) / 86400000);
  if (diff === 1) return `Demain${time}`;
  if (diff === -1) return `Hier${time}`;
  return fmtLong(t.due) + time;
}
