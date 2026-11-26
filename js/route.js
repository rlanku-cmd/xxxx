// Navigation entre les pages. Deux modes :
// - PWA : l'adresse (#/agenda?v=week) suit la page affichée ;
// - page Claude (artifact) : la page courante est gardée en mémoire,
//   car le cadre d'affichage n'accepte que des ancres simples.
export const ARTIFACT_MODE = typeof window !== 'undefined' && !!window.__PLANNER_ARTIFACT__;
let memory = '#/today';
const listeners = new Set();

export function currentHash() {
  return ARTIFACT_MODE ? memory : (location.hash || '#/today');
}
export function go(hash, replace = false) {
  if (ARTIFACT_MODE) {
    memory = hash;
    listeners.forEach((fn) => fn());
  } else if (replace) {
    history.replaceState(null, '', hash);
    listeners.forEach((fn) => fn());
  } else {
    location.hash = hash; // l'événement hashchange déclenche l'affichage
  }
}
export function onRouteChange(fn) {
  listeners.add(fn);
  if (!ARTIFACT_MODE) window.addEventListener('hashchange', fn);
}
