// Statistiques, suivi des absences et bilans hebdomadaires — fonctions pures, testées.
import { addDays, durationMin, toISO, startOfWeek, nowHHMM, academicYear } from './dates.js';
import { visibleEvents, courseActive } from './visibility.js';
import { expandAll, expandEvent } from './recurrence.js';

const doneDate = (t) => (t.doneAt ? toISO(new Date(t.doneAt)) : null);

export function isOverdue(t, today) {
  return !t.done && !!t.due && t.due < today;
}

export function taskStats(tasks, from, to, today) {
  const planned = tasks.filter((t) => t.due && t.due >= from && t.due <= to);
  const plannedDone = planned.filter((t) => t.done);
  const onTime = plannedDone.filter((t) => doneDate(t) <= t.due);
  const completed = tasks.filter((t) => t.done && doneDate(t) >= from && doneDate(t) <= to);
  const overdue = tasks.filter((t) => isOverdue(t, today) && t.due <= to);
  const minutes = completed.reduce((s, t) => s + (Number(t.estimateMin) || 0), 0);
  return {
    planned: planned.length,
    plannedDone: plannedDone.length,
    onTime: onTime.length,
    completed: completed.length,
    overdue: overdue.length,
    minutes,
    rate: planned.length ? Math.round((plannedDone.length / planned.length) * 100) : null,
  };
}

export function tasksByCourse(tasks, courses) {
  const rows = courses.map((c) => {
    const list = tasks.filter((t) => t.courseId === c.id);
    return { course: c, total: list.length, done: list.filter((t) => t.done).length };
  }).filter((r) => r.total > 0);
  const none = tasks.filter((t) => !t.courseId);
  if (none.length) rows.push({ course: { id: null, short: 'Sans matière', color: '#888' }, total: none.length, done: none.filter((t) => t.done).length });
  return rows;
}

// Jours consécutifs (jusqu'à aujourd'hui, ou hier si rien aujourd'hui) avec ≥ 1 tâche validée
export function streak(tasks, today) {
  const days = new Set(tasks.filter((t) => t.done).map(doneDate));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// Une séance de cours est "passée" si sa date est antérieure à aujourd'hui,
// ou si c'est aujourd'hui et que l'heure de fin est dépassée.
export function isPast(occ, today, now) {
  return occ.date < today || (occ.date === today && occ.end <= now);
}

export function courseOccurrences(state, from, to) {
  return expandAll(visibleEvents(state).filter((e) => e.kind === 'cours' && e.courseId), from, to);
}

export function attendanceByCourse(state, today, now = nowHHMM(), from = academicYear(today).start) {
  // Séances terminées, + séances en cours/à venir du jour déjà renseignées (ex. absence signalée le matin)
  const occs = courseOccurrences(state, from, today).filter((o) => isPast(o, today, now) || (state.attendance[o.key] && state.attendance[o.key].status));
  const rows = new Map(state.courses.map((c) => [c.id, {
    course: c, held: 0, heldMin: 0, marked: 0, present: 0, late: 0, absent: 0,
    absentMin: 0, justified: 0, pending: 0, unjustified: 0, rate: 0,
  }]));
  for (const o of occs) {
    const r = rows.get(o.courseId);
    if (!r) continue;
    const min = durationMin(o.start, o.end);
    r.held++; r.heldMin += min;
    const a = state.attendance[o.key];
    if (!a || !a.status) continue;
    r.marked++;
    if (a.status === 'present') r.present++;
    if (a.status === 'retard') r.late++;
    if (a.status === 'absent') {
      r.absent++; r.absentMin += min;
      if (a.justif === 'fourni') r.justified++;
      else if (a.justif === 'a_fournir') r.pending++;
      else r.unjustified++;
    }
  }
  for (const r of rows.values()) r.rate = r.heldMin ? Math.round((r.absentMin / r.heldMin) * 1000) / 10 : 0;
  return [...rows.values()].filter((r) => (r.held > 0 || r.absent > 0) && courseActive(state, r.course.id));
}

export function attendanceTotals(rows) {
  const t = rows.reduce((a, r) => ({
    held: a.held + r.held, heldMin: a.heldMin + r.heldMin, marked: a.marked + r.marked,
    present: a.present + r.present, late: a.late + r.late, absent: a.absent + r.absent,
    absentMin: a.absentMin + r.absentMin, justified: a.justified + r.justified,
    pending: a.pending + r.pending, unjustified: a.unjustified + r.unjustified,
  }), { held: 0, heldMin: 0, marked: 0, present: 0, late: 0, absent: 0, absentMin: 0, justified: 0, pending: 0, unjustified: 0 });
  t.rate = t.heldMin ? Math.round((t.absentMin / t.heldMin) * 1000) / 10 : 0;
  t.unmarked = t.held - t.marked;
  return t;
}

// Liste des absences (pour le suivi des justificatifs)
export function absencesList(state) {
  const out = [];
  for (const [key, a] of Object.entries(state.attendance)) {
    if (a.status !== 'absent') continue;
    const [id, orig] = key.split('@');
    const ev = state.events.find((e) => e.id === id);
    if (!ev) continue;
    const d = orig || ev.date;
    const occ = expandEvent(ev, addDays(d, -60), addDays(d, 60)).find((o) => o.key === key);
    if (occ) out.push({ key, a, occ });
  }
  return out.sort((x, y) => (y.occ.date + y.occ.start).localeCompare(x.occ.date + x.occ.start));
}

// Bilan d'une semaine (lundi → dimanche)
export function weeklyReview(state, monday, today, now = nowHHMM()) {
  const sunday = addDays(monday, 6);
  const ts = taskStats(state.tasks, monday, sunday, today);
  const occs = expandAll(visibleEvents(state), monday, sunday);
  const classes = occs.filter((o) => o.kind === 'cours');
  const personal = occs.filter((o) => o.kind !== 'cours');
  const classMin = classes.reduce((s, o) => s + durationMin(o.start, o.end), 0);
  const pastClasses = classes.filter((o) => isPast(o, today, now) || (state.attendance[o.key] && state.attendance[o.key].status));
  let present = 0, absent = 0, late = 0, unmarked = 0;
  for (const o of pastClasses) {
    const a = state.attendance[o.key];
    if (!a || !a.status) unmarked++;
    else if (a.status === 'present') present++;
    else if (a.status === 'retard') late++;
    else if (a.status === 'absent') absent++;
  }
  const attended = present + late;
  const marked = attended + absent;
  const attendanceRate = marked ? Math.round((attended / marked) * 100) : null;

  // Matière la plus travaillée (tâches validées cette semaine)
  const doneThisWeek = state.tasks.filter((t) => t.done && doneDate(t) >= monday && doneDate(t) <= sunday);
  const per = {};
  for (const t of doneThisWeek) if (t.courseId) per[t.courseId] = (per[t.courseId] || 0) + (Number(t.estimateMin) || 0);
  const topId = Object.keys(per).sort((a, b) => per[b] - per[a])[0];
  const topCourse = topId ? state.courses.find((c) => c.id === topId) : null;

  // Score sur 100 : 60 % réalisation des tâches prévues, 40 % présence
  const parts = [];
  if (ts.rate !== null) parts.push([ts.rate, 60]);
  if (attendanceRate !== null) parts.push([attendanceRate, 40]);
  const wsum = parts.reduce((s, [, w]) => s + w, 0);
  const score = wsum ? Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / wsum) : null;

  return {
    monday, sunday, tasks: ts, classes: classes.length, classMin, personal: personal.length,
    present, late, absent, unmarked, attendanceRate, topCourse, topCourseMin: topId ? per[topId] : 0,
    score, reflection: state.reviews[monday] || null,
  };
}

export function reviewWeeks(state, today) {
  // Semaines depuis la rentrée jusqu'à la semaine en cours (plus récentes d'abord)
  const out = [];
  const start = academicYear(today).start;
  for (let m = startOfWeek(today); m >= startOfWeek(start); m = addDays(m, -7)) out.push(m);
  return out;
}
