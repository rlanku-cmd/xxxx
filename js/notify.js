// Notifications locales : affichées par le service worker quand l'application
// est ouverte (ou en arrière-plan récent). iOS ne permet PAS de programmer une
// notification qui se déclenche app fermée sans serveur de "push" : pour cela,
// utiliser l'export Calendrier (.ics) qui crée de vrais rappels système.
import { expandAll } from './recurrence.js';
import { todayISO, nowHHMM, toMin } from './dates.js';
import { visibleEvents } from './visibility.js';

export function notificationSupport() {
  const hasAPI = typeof Notification !== 'undefined';
  const standalone = (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return { hasAPI, standalone, ios, permission: hasAPI ? Notification.permission : 'unsupported' };
}

export async function requestPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

export async function show(title, body, tag) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
  if (reg) { await reg.showNotification(title, { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' }); return true; }
  new Notification(title, { body, tag });
  return true;
}

const SENT_KEY = 'planner.notified';
function sentSet() {
  try { return new Set(JSON.parse(localStorage.getItem(SENT_KEY) || '[]')); } catch { return new Set(); }
}
function saveSent(set) {
  try { localStorage.setItem(SENT_KEY, JSON.stringify([...set].slice(-300))); } catch { /* ignore */ }
}

// Renvoie la liste des rappels à envoyer maintenant (pure : testable)
export function dueReminders(state, today, now, lead) {
  const out = [];
  const n = toMin(now);
  for (const o of expandAll(visibleEvents(state), today, today)) {
    const d = toMin(o.start) - n;
    if (d >= 0 && d <= lead) out.push({ tag: `ev:${o.key}:${o.date}`, title: o.title, body: `À ${o.start}${o.location ? ' · ' + o.location : ''}` });
  }
  for (const t of state.tasks) {
    if (t.done || t.due !== today || !t.dueTime) continue;
    const d = toMin(t.dueTime) - n;
    if (d >= 0 && d <= lead) out.push({ tag: `task:${t.id}:${t.due}`, title: `À faire : ${t.title}`, body: `Échéance à ${t.dueTime}` });
  }
  return out;
}

export function startReminderLoop(getState) {
  const tick = async () => {
    const s = getState();
    if (!s.settings.notifications) return;
    const sent = sentSet();
    for (const r of dueReminders(s, todayISO(), nowHHMM(), Number(s.settings.notifyLeadMin) || 15)) {
      if (sent.has(r.tag)) continue;
      if (await show(r.title, r.body, r.tag)) sent.add(r.tag);
    }
    saveSent(sent);
  };
  tick();
  return setInterval(tick, 30000);
}
