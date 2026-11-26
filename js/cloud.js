// Synchronisation iPhone ↔ ordinateur (mode page Claude) : l'état complet est gardé
// dans un document privé (visible seulement par toi), et les autres appareils
// reçoivent les modifications en direct. Le stockage local reste un cache.
//
// Règle : au démarrage, la version la plus récente gagne (date de modification).
// Ensuite, toute version venue d'un autre appareil est appliquée, sauf si cet appareil
// a des modifications pas encore envoyées (vrai conflit → la plus récente gagne).
// Ainsi, un léger décalage d'horloge entre appareils ne fait jamais perdre de modification.
export function createCloudSync({ store, ref, onStatus = () => {}, onFirstRun = async () => {}, debounceMs = 800 }) {
  let applying = false;
  let timer = null;
  let queue = Promise.resolve();
  let known = new Set();   // versions déjà vues ici (envoyées ou reçues) : on ignore leur écho
  let dirty = false;       // modifications locales pas encore envoyées
  let started = false;     // première réponse du stockage traitée

  const push = () => {
    const s = store.state;
    const stamp = s.updatedAt || new Date().toISOString();
    if (known.has(stamp) && !dirty) return queue;
    known.add(stamp);
    dirty = false;
    onStatus('saving');
    queue = queue.then(() => ref.set({ json: JSON.stringify(s), updatedAt: stamp }))
      .then(() => onStatus('synced'))
      .catch((e) => { dirty = true; known.delete(stamp); onStatus('error', e); });
    return queue;
  };

  const unsubStore = store.subscribe(() => {
    if (applying) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(push, debounceMs);
  });

  const apply = (body) => {
    try {
      applying = true;
      store.load(JSON.parse(body.json));
      known.add(body.updatedAt);
      dirty = false;
      clearTimeout(timer);
    } finally { applying = false; }
  };

  const handle = async (snap) => {
    if (snap.metadata && snap.metadata.hasPendingWrites) return;
    const fromCache = !!(snap.metadata && snap.metadata.fromCache);
    if (!snap.exists) {
      if (fromCache) return; // attendre la vraie réponse
      if (!started) { started = true; await onFirstRun(); }
      if (store.state.updatedAt) await push();
      onStatus('synced');
      return;
    }
    const body = snap.data();
    if (!started) {
      if (!fromCache) started = true;
      const local = store.state.updatedAt || '';
      if (body.updatedAt > local) apply(body);
      else if (body.updatedAt < local) { dirty = true; await push(); }
      else known.add(body.updatedAt);
    } else if (!known.has(body.updatedAt)) {
      // Version d'un autre appareil
      if (!dirty || body.updatedAt > (store.state.updatedAt || '')) apply(body);
      else await push();
    }
    if (!fromCache) onStatus('synced');
  };

  const unsubSnap = ref.onSnapshot((snap) => { handle(snap); }, (e) => onStatus('error', e));
  return {
    flush: () => { clearTimeout(timer); return push(); },
    stop: () => { unsubStore(); unsubSnap(); clearTimeout(timer); },
  };
}
