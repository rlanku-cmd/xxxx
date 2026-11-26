// Morceaux d'interface réutilisés par plusieurs vues.
import { esc, icon, dueLabel, eventColor } from '../ui.js';
import { isOverdue } from '../stats.js';
import { fmtDuration } from '../dates.js';

export const PRIO = { haute: ['Haute', 'bad'], moyenne: ['Moyenne', 'warn'], basse: ['Basse', ''] };

export function courseChip(courses, id) {
  const c = courses.find((x) => x.id === id);
  if (!c) return '';
  return `<span class="chip"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.short || c.name)}</span>`;
}

export function taskItem(t, ctx) {
  const { courses } = ctx.store.state;
  const late = isOverdue(t, ctx.today);
  const [pl, pc] = PRIO[t.priority] || PRIO.moyenne;
  return `<li class="item ${t.done ? 'done' : ''}" data-task="${esc(t.id)}">
    <button class="check ${t.done ? 'on' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-pressed="${t.done}" aria-label="${t.done ? 'Marquer comme à faire' : 'Valider la tâche'} : ${esc(t.title)}">${icon('check')}</button>
    <div class="main" data-action="edit-task" data-id="${esc(t.id)}">
      <div class="title">${esc(t.title)}</div>
      <div class="meta">
        ${courseChip(courses, t.courseId)}
        ${t.due ? `<span class="${late ? 'chip bad' : ''}">${late ? 'En retard · ' : ''}${esc(dueLabel(t, ctx.today))}</span>` : ''}
        ${t.priority === 'haute' && !t.done ? `<span class="chip ${pc}">${icon('flag', 'sr-icon')}${pl}</span>` : ''}
        ${t.estimateMin ? `<span>${fmtDuration(Number(t.estimateMin))}</span>` : ''}
        ${t.recurrence ? `<span title="Tâche récurrente">↻ ${t.recurrence === 'daily' ? 'quotidienne' : t.recurrence === 'weekly' ? 'hebdo' : 'mensuelle'}</span>` : ''}
      </div>
    </div>
  </li>`;
}

export function attButtons(key, attendance) {
  const a = attendance[key] || {};
  const b = (st, label) => `<button type="button" class="${a.status === st ? 'on ' + st : ''}" data-action="att" data-key="${esc(key)}" data-status="${st}" aria-pressed="${a.status === st}">${label}</button>`;
  let justif = '';
  if (a.status === 'absent') {
    const j = a.justif || 'a_fournir';
    const lab = { a_fournir: 'Justificatif à fournir', fourni: 'Justificatif remis', non_requis: 'Pas de justificatif', aucun: 'Justificatif à fournir' }[j];
    justif = `<button type="button" class="${j === 'fourni' ? 'on present' : j === 'non_requis' ? '' : 'on retard'}" data-action="justif" data-key="${esc(key)}">${lab}</button>`;
  }
  return `<div class="att" role="group" aria-label="Présence">${b('present', 'Présente')}${b('retard', 'En retard')}${b('absent', 'Absente')}${justif}</div>`;
}

export function occStyle(o, courses) {
  return `--c:${esc(eventColor(o, courses))}`;
}
