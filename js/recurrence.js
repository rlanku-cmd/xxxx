// Gestion des activités récurrentes : expansion d'une série en occurrences,
// exceptions (occurrence déplacée ou supprimée), déplacement d'une série.
import { addDays, daysBetween, isoWeekday, startOfWeek, parseISO } from './dates.js';

export function occurrenceKey(ev, origDate) {
  return ev.recurrence ? `${ev.id}@${origDate}` : ev.id;
}

// L'événement a-t-il une occurrence "d'origine" à cette date ?
export function isOriginalOccurrence(ev, d) {
  if (!ev.recurrence) return d === ev.date;
  const r = ev.recurrence;
  if (d < ev.date) return false;
  if (r.until && d > r.until) return false;
  const interval = Math.max(1, Number(r.interval) || 1);
  if (r.freq === 'daily') return daysBetween(ev.date, d) % interval === 0;
  if (r.freq === 'weekly') {
    const days = r.byDay && r.byDay.length ? r.byDay : [isoWeekday(ev.date)];
    if (!days.includes(isoWeekday(d))) return false;
    const weeks = Math.round(daysBetween(startOfWeek(ev.date), startOfWeek(d)) / 7);
    return weeks % interval === 0;
  }
  if (r.freq === 'monthly') {
    const a = parseISO(ev.date), b = parseISO(d);
    if (a.getDate() !== b.getDate()) return false;
    const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    return months % interval === 0;
  }
  return false;
}

function makeOcc(ev, origDate, override) {
  const o = override || {};
  return {
    ...ev,
    ...(o.title ? { title: o.title } : {}),
    ...(o.location !== undefined ? { location: o.location } : {}),
    ...(o.notes !== undefined ? { notes: o.notes } : {}),
    eventId: ev.id,
    key: occurrenceKey(ev, origDate),
    origDate,
    date: o.date || (ev.recurrence ? origDate : ev.date),
    start: o.start || ev.start,
    end: o.end || ev.end,
    moved: !!override,
    recurring: !!ev.recurrence,
  };
}

// Toutes les occurrences d'un événement dont la date (après déplacement) est dans [from, to]
export function expandEvent(ev, from, to) {
  const out = [];
  const exc = ev.exceptions || {};
  if (!ev.recurrence) {
    if (ev.date >= from && ev.date <= to) out.push(makeOcc(ev, ev.date));
    return out;
  }
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (exc[d]) continue; // traité plus bas
    if (isOriginalOccurrence(ev, d)) out.push(makeOcc(ev, d));
  }
  for (const [orig, x] of Object.entries(exc)) {
    if (x.deleted) continue;
    if (!isOriginalOccurrence(ev, orig)) continue;
    const date = x.date || orig;
    if (date >= from && date <= to) out.push(makeOcc(ev, orig, x));
  }
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return out;
}

export function expandAll(events, from, to) {
  const out = [];
  for (const ev of events) out.push(...expandEvent(ev, from, to));
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return out;
}

// Déplacer une occurrence. scope: 'one' (seulement celle-ci) | 'all' (toute la série)
// Renvoie un NOUVEL objet événement (immutabilité).
export function moveOccurrence(ev, origDate, { date, start, end, ...extra }, scope = 'one') {
  if (!ev.recurrence) return { ...ev, ...extra, date, start, end };
  if (scope === 'one') {
    const prev = (ev.exceptions || {})[origDate] || {};
    return { ...ev, exceptions: { ...(ev.exceptions || {}), [origDate]: { ...prev, ...extra, date, start, end } } };
  }
  // Toute la série : décalage en jours appliqué au début et aux jours de la semaine
  const delta = daysBetween(origDate, date);
  const r = { ...ev.recurrence };
  if (r.freq === 'weekly') {
    const days = r.byDay && r.byDay.length ? r.byDay : [isoWeekday(ev.date)];
    r.byDay = [...new Set(days.map((x) => ((x - 1 + delta) % 7 + 7) % 7 + 1))].sort();
  }
  if (r.until) r.until = addDays(r.until, delta);
  return { ...ev, ...extra, date: addDays(ev.date, delta), start, end, recurrence: r, exceptions: {} };
}

// Supprimer. scope: 'one' | 'future' | 'all'. Renvoie null si l'événement entier disparaît.
export function deleteOccurrence(ev, origDate, scope = 'one') {
  if (!ev.recurrence || scope === 'all') return null;
  if (scope === 'future') {
    if (origDate <= ev.date) return null;
    const exceptions = Object.fromEntries(
      Object.entries(ev.exceptions || {}).filter(([d]) => d < origDate));
    return { ...ev, recurrence: { ...ev.recurrence, until: addDays(origDate, -1) }, exceptions };
  }
  return { ...ev, exceptions: { ...(ev.exceptions || {}), [origDate]: { deleted: true } } };
}

export function describeRecurrence(r) {
  if (!r) return 'Unique';
  const n = Math.max(1, Number(r.interval) || 1);
  const J = ['', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  let s;
  if (r.freq === 'daily') s = n === 1 ? 'Tous les jours' : `Tous les ${n} jours`;
  else if (r.freq === 'weekly') {
    const days = (r.byDay || []).map((d) => J[d]).join(', ');
    s = (n === 1 ? 'Chaque semaine' : `Toutes les ${n} semaines`) + (days ? ` (${days})` : '');
  } else s = n === 1 ? 'Chaque mois' : `Tous les ${n} mois`;
  if (r.until) s += ` jusqu'au ${r.until.split('-').reverse().join('/')}`;
  return s;
}
