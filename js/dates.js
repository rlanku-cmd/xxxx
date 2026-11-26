// Utilitaires de dates — tout est en heure LOCALE, au format 'YYYY-MM-DD' / 'HH:MM'.
// On n'utilise jamais toISOString() (qui convertit en UTC et décale les dates).

export const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now = new Date()) {
  return toISO(now);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(iso, n) {
  const d = parseISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

// 1 = lundi … 7 = dimanche
export function isoWeekday(iso) {
  const w = parseISO(iso).getDay();
  return w === 0 ? 7 : w;
}

export function startOfWeek(iso) {
  return addDays(iso, 1 - isoWeekday(iso));
}

export function daysBetween(a, b) {
  // nombre de jours de a vers b (b - a), robuste aux changements d'heure
  const da = parseISO(a), db = parseISO(b);
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
    Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}

export function rangeDays(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function fromMin(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function durationMin(start, end) {
  return Math.max(0, toMin(end) - toMin(start));
}

export function nowHHMM(now = new Date()) {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURT = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

export function fmtLong(iso) {
  const d = parseISO(iso);
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}
export function fmtShort(iso) {
  const d = parseISO(iso);
  return `${JOURS_COURT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export function fmtDM(iso) {
  const d = parseISO(iso);
  return `${d.getDate()} ${MOIS_COURT[d.getMonth()]}`;
}
export function fmtMonth(iso) {
  const d = parseISO(iso);
  return `${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}
export function dayName(iso) { return JOURS[parseISO(iso).getDay()]; }
export function dayShort(iso) { return JOURS_COURT[parseISO(iso).getDay()]; }

export function fmtDuration(min) {
  if (!min) return '0 min';
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

// Numéro de semaine ISO (pour l'affichage)
export function isoWeekNumber(iso) {
  const d = parseISO(iso);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}

// Année scolaire contenant la date (de mi-août à fin juillet)
export function academicYear(iso) {
  const y = Number(iso.slice(0, 4));
  const startY = iso.slice(5) >= '08-15' ? y : y - 1;
  return { start: `${startY}-08-15`, end: `${startY + 1}-07-31` };
}
