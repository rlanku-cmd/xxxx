// Export iCalendar (.ics) : importé dans l'app Calendrier de l'iPhone, il crée
// de vrais rappels système (fonctionnent même application fermée).
import { expandAll } from './recurrence.js';
import { addDays } from './dates.js';
import { visibleEvents } from './visibility.js';

export function icsEscape(s = '') {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function fold(line) {
  // Découpe à 73 caractères (RFC 5545 : 75 octets max ; marge pour les accents)
  const out = [];
  let rest = line;
  while (rest.length > 73) { out.push(rest.slice(0, 73)); rest = ' ' + rest.slice(73); }
  out.push(rest);
  return out.join('\r\n');
}

const dt = (date, hhmm) => `${date.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;

export function buildICS(state, { from, to, alarmMin = 15, includeTasks = true, now = new Date() } = {}) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//personal-planner//FR', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:Mon planner'];
  const courses = Object.fromEntries(state.courses.map((c) => [c.id, c]));
  for (const o of expandAll(visibleEvents(state), from, to)) {
    L.push('BEGIN:VEVENT', `UID:${o.key.replace(/[^\w@.-]/g, '_')}@personal-planner`, `DTSTAMP:${stamp}`,
      `DTSTART:${dt(o.date, o.start)}`, `DTEND:${dt(o.date, o.end)}`, `SUMMARY:${icsEscape(o.title)}`);
    if (o.location) L.push(`LOCATION:${icsEscape(o.location)}`);
    const desc = [o.courseId && courses[o.courseId] ? courses[o.courseId].name : '', o.notes].filter(Boolean).join('\n');
    if (desc) L.push(`DESCRIPTION:${icsEscape(desc)}`);
    if (alarmMin > 0) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(o.title)}`, `TRIGGER:-PT${alarmMin}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  if (includeTasks) {
    for (const t of state.tasks.filter((x) => !x.done && x.due && x.due >= from && x.due <= to)) {
      L.push('BEGIN:VEVENT', `UID:${t.id}@personal-planner-task`, `DTSTAMP:${stamp}`);
      if (t.dueTime) {
        L.push(`DTSTART:${dt(t.due, t.dueTime)}`, `DTEND:${dt(t.due, t.dueTime)}`);
      } else {
        L.push(`DTSTART;VALUE=DATE:${t.due.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(t.due, 1).replace(/-/g, '')}`);
      }
      L.push(`SUMMARY:${icsEscape('✓ ' + t.title)}`);
      if (t.notes) L.push(`DESCRIPTION:${icsEscape(t.notes)}`);
      // tâche sans heure : rappel la veille à 18 h ; avec heure : X min avant
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(t.title)}`,
        t.dueTime ? `TRIGGER:-PT${Math.max(alarmMin, 5)}M` : 'TRIGGER:-PT6H', 'END:VALARM', 'END:VEVENT');
    }
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
