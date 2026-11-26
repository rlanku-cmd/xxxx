import { esc, icon } from '../ui.js';
import { fmtLong, addDays, startOfWeek, fmtDuration, toISO, isoWeekday } from '../dates.js';
import { expandAll } from '../recurrence.js';
import { isOverdue, streak, taskStats, attendanceByCourse, attendanceTotals, absencesList, isPast } from '../stats.js';
import { taskItem, attButtons, occStyle } from './parts.js';
import { visibleEvents } from '../visibility.js';

export function render(ctx) {
  const { store, today, now } = ctx;
  const s = store.state;
  const hour = Number(now.slice(0, 2));
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const name = s.settings.name ? `, ${esc(s.settings.name)}` : '';
  const occs = expandAll(visibleEvents(s), today, today);
  occs.forEach((o) => ctx.occs.set(o.key + '|' + o.date, o));
  const tasksToday = s.tasks.filter((t) => t.due === today);
  const overdue = s.tasks.filter((t) => isOverdue(t, today));
  const doneToday = s.tasks.filter((t) => t.done && t.doneAt && toISO(new Date(t.doneAt)) === today);
  const openToday = [...overdue, ...tasksToday.filter((t) => !t.done)];
  const monday = startOfWeek(today);
  const ws = taskStats(s.tasks, monday, addDays(monday, 6), today);
  const st = streak(s.tasks, today);
  const att = attendanceTotals(attendanceByCourse(s, today, now));
  const pending = absencesList(s).filter((x) => x.a.justif === 'a_fournir');

  // Prochain cours (aujourd'hui ou plus tard)
  const upcoming = expandAll(visibleEvents(s).filter((e) => e.kind === 'cours'), today, addDays(today, 45))
    .find((o) => o.date > today || o.end > now);
  const upcomingTasks = s.tasks.filter((t) => !t.done && t.due && t.due > today && t.due <= addDays(today, 7))
    .sort((a, b) => (a.due + (a.dueTime || '')).localeCompare(b.due + (b.dueTime || '')));

  const timeline = occs.length ? `<ul class="tl">${occs.map((o) => {
    const past = isPast(o, today, now);
    const cur = o.start <= now && o.end > now;
    const showAtt = o.kind === 'cours' && o.courseId && (past || cur);
    return `<li class="${past ? 'past' : ''} ${cur ? 'now' : ''}" style="${occStyle(o, s.courses)}">
      <div class="time">${o.start}<small>${o.end}</small></div>
      <div class="bd"><div class="title" data-action="edit-occ" data-occ="${esc(o.key + '|' + o.date)}">${esc(o.title)}${cur ? ' <span class="chip accent">En cours</span>' : ''}</div>
        <div class="meta">${o.location ? `<span>${esc(o.location)}</span>` : ''}${o.recurring ? '<span>↻</span>' : ''}${o.moved ? '<span>déplacé</span>' : ''}</div>
        ${showAtt ? attButtons(o.key, s.attendance) : ''}
      </div></li>`;
  }).join('')}</ul>` : `<div class="empty">Aucun cours ni activité aujourd'hui.${isoWeekday(today) >= 6 ? ' Profite du week-end !' : ''}</div>`;

  return `
  <div class="page-head"><div><h1>${hello}${name}</h1><div class="sub">${esc(fmtLong(today).replace(/^./, (c) => c.toUpperCase()))}</div></div>
    <button class="btn primary" data-action="new-task">${icon('plus')}Tâche</button></div>

  ${!s.courses.length && !s.events.length ? `<div class="alert info section" style="margin-bottom:14px"><b>Bienvenue !</b> Commence par importer ton fichier d'horaire dans <a href="#/settings">Réglages › Mon horaire</a>, ou ajoute tes activités dans l'agenda.</div>` : ''}
  ${pending.length ? `<div class="alert section" style="margin-bottom:14px"><b>${pending.length} justificatif${pending.length > 1 ? 's' : ''} d'absence à remettre.</b> <a href="#/courses?tab=absences">Voir le suivi</a></div>` : ''}

  <div class="kpis section">
    <div class="kpi"><div class="v">${tasksToday.filter((t) => t.done).length}<small> / ${tasksToday.length}</small></div><div class="l">Tâches du jour faites</div></div>
    <div class="kpi"><div class="v" style="${overdue.length ? 'color:var(--bad)' : ''}">${overdue.length}</div><div class="l">En retard</div></div>
    <div class="kpi"><div class="v">${ws.rate === null ? '–' : ws.rate + '<small> %</small>'}</div><div class="l">Réalisation de la semaine</div></div>
    <div class="kpi"><div class="v">${st}<small> j</small></div><div class="l">Série de jours actifs</div></div>
  </div>

  <div class="grid three">
    <div class="stack">
      <section class="card"><div class="row"><h2>Mon programme du jour</h2><span class="spacer"></span><a class="btn small ghost" href="#/agenda?v=day&d=${today}">Agenda ${icon('right')}</a></div>${timeline}</section>
      <section class="card"><div class="row"><h2>À faire aujourd'hui</h2><span class="spacer"></span><span class="muted small">${doneToday.length} validée${doneToday.length > 1 ? 's' : ''} aujourd'hui</span></div>
        ${openToday.length ? `<ul class="list">${openToday.map((t) => taskItem(t, ctx)).join('')}</ul>` : `<div class="empty">Rien d'urgent. ${tasksToday.length ? 'Tout est validé, bravo !' : 'Ajoute une tâche avec le bouton +.'}</div>`}
        ${tasksToday.filter((t) => t.done).length ? `<details><summary class="muted small" style="cursor:pointer;padding:6px 0">Terminées aujourd'hui (${tasksToday.filter((t) => t.done).length})</summary><ul class="list">${tasksToday.filter((t) => t.done).map((t) => taskItem(t, ctx)).join('')}</ul></details>` : ''}
      </section>
    </div>
    <div class="stack">
      ${upcoming ? `<section class="card" style="${occStyle(upcoming, s.courses)}"><h2>Prochain cours</h2>
        <div style="border-left:3px solid var(--c);padding-left:10px"><div style="font-weight:700">${esc(upcoming.title)}</div>
        <div class="muted small">${upcoming.date === today ? "Aujourd'hui" : esc(fmtLong(upcoming.date))} · ${upcoming.start}–${upcoming.end}${upcoming.location ? ' · ' + esc(upcoming.location) : ''}</div></div></section>` : ''}
      <section class="card"><h2>Cette semaine</h2>
        ${upcomingTasks.length ? `<ul class="list">${upcomingTasks.slice(0, 6).map((t) => taskItem(t, ctx)).join('')}</ul>` : '<div class="muted small">Aucune échéance dans les 7 prochains jours.</div>'}
      </section>
      <section class="card"><h2>Présence</h2>
        <dl class="kv"><dt>Taux d'absence</dt><dd><b>${att.rate} %</b> des heures de cours passées</dd>
        <dt>Absences</dt><dd>${att.absent} (${att.justified} justifiée${att.justified > 1 ? 's' : ''})</dd>
        <dt>Non renseignées</dt><dd>${att.unmarked} séance${att.unmarked > 1 ? 's' : ''}</dd></dl>
        <div style="margin-top:10px"><a href="#/courses?tab=absences">Gérer présences & justificatifs</a></div>
      </section>
      <section class="card"><h2>Bilan</h2><p class="small muted" style="margin:0 0 8px">${ws.completed} tâche${ws.completed > 1 ? 's' : ''} validée${ws.completed > 1 ? 's' : ''} cette semaine · ${fmtDuration(ws.minutes)} de travail estimé.</p>
        <a class="btn small" href="#/review">Faire mon bilan de la semaine</a></section>
    </div>
  </div>`;
}
