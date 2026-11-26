import { esc, icon, toast } from '../ui.js';
import { addDays, startOfWeek, fmtDM, fmtDuration, isoWeekNumber } from '../dates.js';
import { weeklyReview, reviewWeeks } from '../stats.js';

export function render(ctx) {
  const s = ctx.store.state;
  const cur = startOfWeek(ctx.today);
  const m = ctx.params.w || cur;
  const r = weeklyReview(s, m, ctx.today, ctx.now);
  const ref = r.reflection || {};
  const energy = Number(ref.energy) || 0;
  const scoreTxt = r.score === null ? '–' : r.score;
  const history = reviewWeeks(s, ctx.today).slice(0, 12).map((w) => {
    const x = weeklyReview(s, w, ctx.today, ctx.now);
    return `<li class="item"><div class="main" data-w="${w}"><div class="title">Semaine ${isoWeekNumber(w)} · ${fmtDM(w)} – ${fmtDM(addDays(w, 6))}</div>
      <div class="meta"><span>${x.tasks.completed} tâche(s)</span><span>${x.classes} cours</span>${x.absent ? `<span class="chip warn">${x.absent} abs.</span>` : ''}${x.reflection ? '<span class="chip good">Bilan rédigé</span>' : ''}</div></div>
      <div style="font-weight:800;font-size:18px">${x.score ?? '–'}</div></li>`;
  }).join('');
  return `<div class="page-head"><div><h1>Bilan hebdomadaire</h1><div class="sub">Semaine ${isoWeekNumber(m)} · du ${fmtDM(m)} au ${fmtDM(addDays(m, 6))}${m === cur ? ' (en cours)' : ''}</div></div>
    <div class="row"><button class="btn icon" data-w="${addDays(m, -7)}" aria-label="Semaine précédente">${icon('left')}</button>
    <button class="btn small" data-w="${cur}">Cette semaine</button>
    <button class="btn icon" data-w="${addDays(m, 7)}" aria-label="Semaine suivante" ${m >= cur ? 'disabled' : ''}>${icon('right')}</button></div></div>
  <div class="grid two">
    <section class="card"><div class="row"><div><div class="muted small" style="font-weight:700">SCORE DE LA SEMAINE</div><div class="score">${scoreTxt}<small style="font-size:18px" class="muted">${r.score === null ? '' : ' / 100'}</small></div></div></div>
      <p class="small muted" style="margin-top:0">60 % réalisation des tâches prévues + 40 % présence aux cours (seulement ce qui est mesurable).</p>
      <dl class="kv">
        <dt>Tâches prévues</dt><dd>${r.tasks.plannedDone} faites sur ${r.tasks.planned}${r.tasks.rate !== null ? ` (${r.tasks.rate} %)` : ''}</dd>
        <dt>Tâches validées</dt><dd>${r.tasks.completed} · ${fmtDuration(r.tasks.minutes)} de travail estimé</dd>
        <dt>Faites à temps</dt><dd>${r.tasks.onTime}</dd>
        <dt>En retard</dt><dd>${r.tasks.overdue}</dd>
        <dt>Cours</dt><dd>${r.classes} séance(s) · ${fmtDuration(r.classMin)}</dd>
        <dt>Présence</dt><dd>${r.present} présente · ${r.late} retard · ${r.absent} absente${r.unmarked ? ` · <span style="color:var(--warn)">${r.unmarked} non renseignée(s)</span>` : ''}</dd>
        <dt>Activités perso</dt><dd>${r.personal}</dd>
        <dt>Matière la + travaillée</dt><dd>${r.topCourse ? `${esc(r.topCourse.short)} (${fmtDuration(r.topCourseMin)})` : '—'}</dd>
      </dl></section>
    <section class="card"><h2>Ma réflexion</h2>
      <form id="review-form" class="fields">
        <label class="field"><span>Mes réussites</span><textarea name="wins" placeholder="Ce dont je suis fière cette semaine…">${esc(ref.wins || '')}</textarea></label>
        <label class="field"><span>Mes difficultés</span><textarea name="difficulties">${esc(ref.difficulties || '')}</textarea></label>
        <label class="field"><span>Ce que j'ai appris / ce que je change</span><textarea name="lessons">${esc(ref.lessons || '')}</textarea></label>
        <label class="field"><span>Mes 3 priorités pour la semaine prochaine</span><textarea name="priorities">${esc(ref.priorities || '')}</textarea></label>
        <div class="field"><span class="muted small" style="font-weight:600">Énergie / motivation</span>
          <div class="stars" role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${energy === n ? 'on' : ''}" data-energy="${n}" aria-pressed="${energy === n}">${n}</button>`).join('')}</div>
          <input type="hidden" name="energy" value="${energy || ''}"></div>
        <div class="row"><button class="btn primary" type="submit">Enregistrer le bilan</button>${ref.savedAt ? `<span class="small muted">Enregistré le ${new Date(ref.savedAt).toLocaleDateString('fr-BE')}</span>` : ''}</div>
      </form></section>
  </div>
  <section class="card" style="margin-top:14px"><h2>Historique</h2><ul class="list">${history}</ul></section>`;
}

export function bind(root, ctx) {
  const m = ctx.params.w || startOfWeek(ctx.today);
  root.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => ctx.nav(`#/review?w=${b.dataset.w}`, true); });
  const f = root.querySelector('#review-form');
  f.querySelectorAll('[data-energy]').forEach((b) => {
    b.onclick = () => {
      f.energy.value = b.dataset.energy;
      f.querySelectorAll('[data-energy]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    };
  });
  f.onsubmit = (e) => {
    e.preventDefault();
    ctx.store.saveReview(m, { wins: f.wins.value, difficulties: f.difficulties.value, lessons: f.lessons.value, priorities: f.priorities.value, energy: Number(f.energy.value) || null });
    toast('Bilan enregistré');
  };
}
