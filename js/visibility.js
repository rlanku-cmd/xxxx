// Statut d'une matière : 'actif' (suivie), 'dispense' (dispensée), 'conditionnel' (seulement si…).
// Les séances des matières non suivies sont masquées partout (agenda, stats, rappels, export).
export const STATUS = {
  actif: 'Je suis ce cours',
  conditionnel: 'Conditionnel (pas encore suivi)',
  dispense: 'Dispensée',
};

export function courseActive(state, id) {
  if (!id) return true;
  const c = state.courses.find((x) => x.id === id);
  return !c || !c.status || c.status === 'actif';
}

export function visibleEvents(state) {
  return state.events.filter((e) => courseActive(state, e.courseId));
}
