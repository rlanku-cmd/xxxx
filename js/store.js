// État de l'application + persistance (localStorage) + opérations métier.
// Toutes les vues lisent le même état : une modification est immédiatement visible partout.
import { addDays, addMonths, todayISO } from './dates.js';
import { moveOccurrence, deleteOccurrence } from './recurrence.js';

export const STORAGE_KEY = 'planner.data.v1';
export const SCHEMA_VERSION = 1;

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyState() {
  return {
    schema: SCHEMA_VERSION,
    settings: {
      name: '',
      programme: '',
      absenceAlert: 20,        // % d'absences au-delà duquel on alerte (à adapter au règlement)
      notifications: false,
      notifyLeadMin: 15,
      theme: 'auto',
      dayStart: 7, dayEnd: 22,
    },
    courses: [],
    events: [],
    tasks: [],
    attendance: {},  // clé d'occurrence -> { status, justif, justifNote, justifDate }
    reviews: {},     // lundi 'YYYY-MM-DD' -> { wins, difficulties, lessons, priorities, energy, savedAt }
    updatedAt: null,
  };
}

// Fusionne un fichier d'horaire (type 'planner-horaire') dans les données, sans rien effacer :
// - matières : ajoutées si absentes, sinon on garde les modifications faites dans l'app ;
// - séances : ajoutées si absentes (et jamais ré-ajoutées si elles ont été supprimées dans l'app) ;
// - tâches fournies : ajoutées si absentes.
export function mergeSchedule(state, file) {
  if (!file || file.type !== 'planner-horaire' || !Array.isArray(file.courses) || !Array.isArray(file.events))
    throw new Error('Ce fichier n\u2019est pas un fichier d\u2019horaire du planner.');
  const s = { ...state };
  const haveC = new Set(s.courses.map((c) => c.id));
  const newCourses = file.courses.filter((c) => c && c.id && !haveC.has(c.id)).map((c) => ({ status: 'actif', ...c }));
  s.courses = [...s.courses, ...newCourses];
  const haveE = new Set(s.events.map((e) => e.id));
  const removed = new Set(s.removedSeedIds || []);
  const newEvents = file.events.filter((e) => e && e.id && e.date && !haveE.has(e.id) && !removed.has(e.id))
    .map((e) => ({ exceptions: {}, recurrence: null, ...e, school: true }));
  s.events = [...s.events, ...newEvents];
  const haveT = new Set([...s.tasks.map((t) => t.id), ...(s.importedTaskIds || [])]);
  const newTasks = (file.tasks || []).filter((t) => t && t.id && t.title && !haveT.has(t.id));
  s.tasks = [...s.tasks, ...newTasks];
  s.importedTaskIds = [...new Set([...(s.importedTaskIds || []), ...(file.tasks || []).map((t) => t && t.id).filter(Boolean)])];
  if (file.programme) s.settings = { ...s.settings, programme: file.programme };
  return { state: s, added: { courses: newCourses.length, events: newEvents.length, tasks: newTasks.length } };
}

export function migrate(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw, settings: { ...base.settings, ...(raw.settings || {}) } };
  for (const k of ['courses', 'events', 'tasks']) if (!Array.isArray(s[k])) s[k] = [];
  for (const k of ['attendance', 'reviews']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  s.schema = SCHEMA_VERSION;
  delete s.seedVersion;
  return s;
}

export function validateImport(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Fichier illisible.');
  if (!Array.isArray(obj.tasks) || !Array.isArray(obj.events) || !Array.isArray(obj.courses))
    throw new Error('Ce fichier n’est pas une sauvegarde du planner.');
  return migrate(obj);
}

// ---------- Store observable ----------
export function createStore(storage = globalThis.localStorage) {
  let state;
  let lastError = null;
  const subs = new Set();

  function read() {
    try {
      const txt = storage && storage.getItem(STORAGE_KEY);
      return migrate(txt ? JSON.parse(txt) : null);
    } catch (e) {
      lastError = e;
      return migrate(null);
    }
  }
  function write() {
    try {
      storage && storage.setItem(STORAGE_KEY, JSON.stringify(state));
      lastError = null;
      return true;
    } catch (e) {
      lastError = e;
      return false;
    }
  }
  state = read();
  write();

  const api = {
    get state() { return state; },
    get lastError() { return lastError; },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    set(next) {
      state = { ...next, updatedAt: new Date().toISOString() };
      write();
      subs.forEach((fn) => fn(state));
    },
    update(fn) { api.set(fn(state)); },
    reload() { state = read(); subs.forEach((fn) => fn(state)); },
    // Remplace l'état par une version reçue d'un autre appareil (garde sa date de modification)
    load(obj) { state = migrate(obj); write(); subs.forEach((fn) => fn(state)); },
    replaceAll(obj) { api.set(validateImport(obj)); },
    importSchedule(file) {
      const r = mergeSchedule(state, file);
      const a = r.added;
      if (a.courses || a.events || a.tasks || (file.programme && file.programme !== state.settings.programme)) api.set(r.state);
      return a;
    },
    reset() { state = migrate(null); write(); subs.forEach((fn) => fn(state)); },

    // ----- Tâches -----
    addTask(t) {
      const task = {
        id: uid('t'), title: '', notes: '', courseId: null, due: null, dueTime: '',
        priority: 'moyenne', estimateMin: 30, done: false, doneAt: null,
        createdAt: new Date().toISOString(), recurrence: null, ...t,
      };
      if (!task.title.trim()) throw new Error('Le titre est obligatoire.');
      api.update((s) => ({ ...s, tasks: [...s.tasks, task] }));
      return task;
    },
    updateTask(id, patch) {
      api.update((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    },
    deleteTask(id) {
      api.update((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }));
    },
    toggleTask(id, now = new Date()) {
      api.update((s) => toggleTaskIn(s, id, now));
    },

    // ----- Événements -----
    addEvent(e) {
      const ev = {
        id: uid('e'), title: '', courseId: null, kind: 'perso', date: todayISO(),
        start: '09:00', end: '10:00', location: '', notes: '', recurrence: null, exceptions: {}, ...e,
      };
      if (!ev.title.trim()) throw new Error('Le titre est obligatoire.');
      if (ev.end <= ev.start) throw new Error('L’heure de fin doit être après le début.');
      api.update((s) => ({ ...s, events: [...s.events, ev] }));
      return ev;
    },
    updateEvent(id, patch) {
      if (patch.start && patch.end && patch.end <= patch.start)
        throw new Error('L’heure de fin doit être après le début.');
      api.update((s) => ({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
    },
    moveEvent(id, origDate, target, scope = 'one') {
      api.update((s) => ({
        ...s, events: s.events.map((e) => (e.id === id ? moveOccurrence(e, origDate, target, scope) : e)),
      }));
    },
    deleteEvent(id, origDate, scope = 'all') {
      api.update((s) => {
        const ev = s.events.find((e) => e.id === id);
        if (!ev) return s;
        const next = deleteOccurrence(ev, origDate || ev.date, scope);
        const events = next ? s.events.map((e) => (e.id === id ? next : e)) : s.events.filter((e) => e.id !== id);
        const removedSeedIds = !next && ev.school ? [...(s.removedSeedIds || []), id] : s.removedSeedIds;
        return { ...s, events, removedSeedIds };
      });
    },

    // ----- Présences -----
    setAttendance(key, patch) {
      api.update((s) => {
        const cur = s.attendance[key] || { status: null, justif: 'aucun', justifNote: '', justifDate: '' };
        const next = { ...cur, ...patch };
        if (next.status === 'absent' && (!cur.status || cur.status !== 'absent') && next.justif === 'aucun')
          next.justif = 'a_fournir';
        if (next.status !== 'absent' && patch.status) { next.justif = 'aucun'; }
        const attendance = { ...s.attendance };
        if (!next.status) delete attendance[key]; else attendance[key] = next;
        return { ...s, attendance };
      });
    },

    // ----- Bilans -----
    saveReview(monday, data) {
      api.update((s) => ({
        ...s, reviews: { ...s.reviews, [monday]: { ...(s.reviews[monday] || {}), ...data, savedAt: new Date().toISOString() } },
      }));
    },

    // ----- Matières / réglages -----
    updateCourse(id, patch) {
      api.update((s) => ({ ...s, courses: s.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
    },
    addCourse(c) {
      const course = { id: uid('c'), name: '', short: '', code: '', teacher: '', periods: 0, ects: null, color: '#5b6b7c', status: 'actif', ...c };
      if (!course.name.trim()) throw new Error('Le nom est obligatoire.');
      if (!course.short) course.short = course.name;
      api.update((s) => ({ ...s, courses: [...s.courses, course] }));
      return course;
    },
    updateSettings(patch) {
      api.update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    },
  };
  return api;
}

// Valider / dévalider une tâche. Une tâche récurrente génère la suivante quand on la valide.
export function toggleTaskIn(s, id, now = new Date()) {
  const t = s.tasks.find((x) => x.id === id);
  if (!t) return s;
  let tasks = s.tasks;
  if (!t.done) {
    const patch = { done: true, doneAt: now.toISOString() };
    let spawned = null;
    if (t.recurrence) {
      const base = t.due || todayISO(now);
      const due = t.recurrence === 'daily' ? addDays(base, 1)
        : t.recurrence === 'weekly' ? addDays(base, 7) : addMonths(base, 1);
      spawned = { ...t, id: uid('t'), due, done: false, doneAt: null, spawnedNextId: null, createdAt: now.toISOString() };
      patch.spawnedNextId = spawned.id;
    }
    tasks = tasks.map((x) => (x.id === id ? { ...x, ...patch } : x));
    if (spawned) tasks = [...tasks, spawned];
  } else {
    // Annuler la validation : on retire l'occurrence suivante si elle n'a pas été touchée.
    const next = t.spawnedNextId && tasks.find((x) => x.id === t.spawnedNextId);
    tasks = tasks.map((x) => (x.id === id ? { ...x, done: false, doneAt: null, spawnedNextId: null } : x));
    if (next && !next.done) tasks = tasks.filter((x) => x.id !== next.id);
  }
  return { ...s, tasks };
}
