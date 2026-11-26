import { esc, icon, courseOptions, toast } from '../ui.js';
import { addDays, startOfWeek } from '../dates.js';
import { isOverdue } from '../stats.js';
import { taskItem } from './parts.js';

const PR = { haute: 0, moyenne: 1, basse: 2 };
const sortTasks = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.dueTime || '99').localeCompare(b.dueTime || '99') || PR[a.priority] - PR[b.priority];

export function render(ctx) {
  const s = ctx.store.state;
  const p = ctx.params;
  const tab = p.tab || 'todo';
  const course = p.course || '';
  const q = (p.q || '').toLowerCase();
  const today = ctx.today;
  let list = s.tasks.filter((t) => (!course || t.courseId === course) && (!q || (t.title + ' ' + (t.notes || '')).toLowerCase().includes(q)));
  const counts = {
    todo: list.filter((t) => !t.done).length,
    today: list.filter((t) => !t.done && (t.due === today || isOverdue(t, today))).length,
    late: list.filter((t) => isOverdue(t, today)).length,
    done: list.filter((t) => t.done).length,
    all: list.length,
  };
  if (tab === 'todo') list = list.filter((t) => !t.done);
  if (tab === 'today') list = list.filter((t) => !t.done && (t.due === today || isOverdue(t, today)));
  if (tab === 'late') list = list.filter((t) => isOverdue(t, today));
  if (tab === 'done') list = list.filter((t) => t.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  else list.sort(sortTasks);

  let content;
  if (!list.length) content = `<div class="empty">${tab === 'done' ? 'Aucune tâche terminée pour l’instant.' : 'Aucune tâche ici.'}</div>`;
  else if (tab === 'done') content = `<ul class="list">${list.map((t) => taskItem(t, ctx)).join('')}</ul>`;
  else {
    const endWeek = addDays(startOfWeek(today), 6);
    const groups = [
      ['En retard', (t) => isOverdue(t, today), 'bad'],
      ['Aujourd’hui', (t) => t.due === today],
      ['Demain', (t) => t.due === addDays(today, 1)],
      ['Cette semaine', (t) => t.due > addDays(today, 1) && t.due <= endWeek],
      ['Plus tard', (t) => t.due > endWeek],
      ['Sans échéance', (t) => !t.due],
      ['Terminées', (t) => t.done && t.due && t.due <= today],
    ];
    const used = new Set();
    content = groups.map(([title, f, cls]) => {
      const g = list.filter((t) => !used.has(t.id) && (title === 'Terminées' ? f(t) : !t.done && f(t)));
      g.forEach((t) => used.add(t.id));
      return g.length ? `<div class="group-title ${cls || ''}">${title} · ${g.length}</div><ul class="list">${g.map((t) => taskItem(t, ctx)).join('')}</ul>` : '';
    }).join('');
    const rest = list.filter((t) => !used.has(t.id));
    if (rest.length) content += `<div class="group-title">Autres · ${rest.length}</div><ul class="list">${rest.map((t) => taskItem(t, ctx)).join('')}</ul>`;
  }
  const tb = (id, l) => `<button class="${tab === id ? 'on' : ''}" data-tab="${id}">${l}<span class="count">${counts[id]}</span></button>`;
  return `<div class="page-head"><div><h1>Tâches</h1><div class="sub">${counts.todo} à faire · ${counts.done} terminée${counts.done > 1 ? 's' : ''}</div></div>
      <button class="btn primary" data-action="new-task">${icon('plus')}Nouvelle tâche</button></div>
    <form class="quick-add section" id="quick-add" autocomplete="off">
      <input type="text" name="title" placeholder="Ajout rapide : tape une tâche pour aujourd'hui et valide…" aria-label="Ajout rapide d'une tâche">
      <button class="btn" type="submit">Ajouter</button>
    </form>
    <div class="tabs" role="tablist">${tb('todo', 'À faire')}${tb('today', 'Aujourd’hui')}${tb('late', 'En retard')}${tb('done', 'Terminées')}${tb('all', 'Toutes')}</div>
    <div class="filters">
      <select id="f-course" aria-label="Filtrer par matière">${courseOptions(s.courses, course, 'Toutes les matières')}</select>
      <input type="search" id="f-q" placeholder="Rechercher…" value="${esc(p.q || '')}" aria-label="Rechercher">
    </div>
    <section class="card">${content}</section>`;
}

export function bind(root, ctx) {
  const p = ctx.params;
  const go = (patch) => {
    const n = { ...p, ...patch };
    const qs = Object.entries(n).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    ctx.nav(`#/tasks${qs ? '?' + qs : ''}`, true);
  };
  root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => go({ tab: b.dataset.tab }); });
  root.querySelector('#f-course').onchange = (e) => go({ course: e.target.value });
  let tmr;
  const qi = root.querySelector('#f-q');
  qi.oninput = (e) => { clearTimeout(tmr); tmr = setTimeout(() => go({ q: e.target.value }), 250); };
  if (p.q) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
  root.querySelector('#quick-add').onsubmit = (e) => {
    e.preventDefault();
    const title = e.target.title.value.trim();
    if (!title) return;
    ctx.store.addTask({ title, due: ctx.today, courseId: p.course || null });
    toast('Tâche ajoutée pour aujourd’hui');
    setTimeout(() => { const i = document.querySelector('#quick-add input'); if (i) i.focus(); }, 0);
  };
}
