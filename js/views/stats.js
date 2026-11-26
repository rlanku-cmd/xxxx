import { esc } from '../ui.js';
import { addDays, startOfWeek, toISO, fmtDuration, dayShort, parseISO, fmtDM, academicYear } from '../dates.js';
import { taskStats, tasksByCourse, streak, attendanceByCourse, attendanceTotals, weeklyReview } from '../stats.js';

function barChart(data, label) {
  // data: [{x: 'lun 3', v: n, tip}] — une seule série, couleur d'accent, survol = info-bulle
  const W = 640, H = 170, pl = 26, pb = 22, pt = 10;
  const max = Math.max(1, ...data.map((d) => d.v));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = Math.ceil(max / step) * step;
  const bw = (W - pl) / data.length;
  const y = (v) => pt + (H - pt - pb) * (1 - v / top);
  const grid = [];
  for (let v = 0; v <= top; v += step) grid.push(`<line class="grid-l" x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis-t" x="${pl - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`);
  const bars = data.map((d, i) => {
    const x = pl + i * bw + bw * 0.18, w = bw * 0.64;
    const h = Math.max(d.v ? 2 : 0, y(0) - y(d.v));
    const r = Math.min(4, w / 2, h);
    const path = d.v ? `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + w - r} Q${x + w},${y(0) - h} ${x + w},${y(0) - h + r} V${y(0)} Z` : '';
    return `${d.v ? `<path class="bar-m" d="${path}"/>` : `<rect class="bar-m zero" x="${x}" y="${y(0) - 1}" width="${w}" height="1"/>`}
      ${i % (data.length > 14 ? 2 : 1) === 0 ? `<text class="axis-t" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${esc(d.x)}</text>` : ''}
      <rect class="hit" x="${pl + i * bw}" y="0" width="${bw}" height="${H}" data-tip="${esc(d.tip)}" data-cx="${(pl + i * bw + bw / 2) / W}" data-cy="${y(d.v) / H}"/>`;
  }).join('');
  return `<div class="chart" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 ${W} ${H}">${grid.join('')}${bars}</svg><div class="tip" hidden></div></div>
    <details class="small"><summary class="muted" style="cursor:pointer;margin-top:6px">Voir en tableau</summary><table><tbody>${data.map((d) => `<tr><td>${esc(d.tip.split(' : ')[0])}</td><td class="num">${d.v}</td></tr>`).join('')}</tbody></table></details>`;
}

export function render(ctx) {
  const s = ctx.store.state;
  const per = ctx.params.p || 'week';
  const today = ctx.today;
  let from, to, label;
  if (per === 'week') { from = startOfWeek(today); to = addDays(from, 6); label = 'cette semaine'; }
  else if (per === 'month') { from = today.slice(0, 8) + '01'; to = toISO(new Date(parseISO(from).getFullYear(), parseISO(from).getMonth() + 1, 0)); label = 'ce mois-ci'; }
  else { ({ start: from, end: to } = academicYear(today)); label = 'depuis la rentrée'; }
  const ts = taskStats(s.tasks, from, to, today);
  const st = streak(s.tasks, today);
  const att = attendanceTotals(attendanceByCourse(s, today, ctx.now));
  const byCourse = tasksByCourse(s.tasks, s.courses);

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const doneDay = (d) => s.tasks.filter((t) => t.done && t.doneAt && toISO(new Date(t.doneAt)) === d).length;
  const chart = barChart(days.map((d) => ({ x: `${dayShort(d).slice(0, 2)} ${parseISO(d).getDate()}`, v: doneDay(d), tip: `${dayShort(d)} ${fmtDM(d)} : ${doneDay(d)} tâche(s)` })), 'Tâches validées par jour sur 14 jours');

  const weeks = Array.from({ length: 8 }, (_, i) => addDays(startOfWeek(today), -7 * (7 - i)));
  const wr = weeks.map((m) => ({ m, r: weeklyReview(s, m, today, ctx.now) }));
  const chart2 = barChart(wr.map(({ m, r }) => ({ x: fmtDM(m), v: r.tasks.completed, tip: `Sem. du ${fmtDM(m)} : ${r.tasks.completed} tâche(s) · score ${r.score ?? '–'}` })), 'Tâches validées par semaine');

  const seg = (v, l) => `<button class="${per === v ? 'on' : ''}" data-p="${v}">${l}</button>`;
  return `<div class="page-head"><div><h1>Statistiques</h1><div class="sub">Calculées en direct à partir de tes tâches, de l'agenda et des présences.</div></div>
    <div class="seg">${seg('week', 'Semaine')}${seg('month', 'Mois')}${seg('year', 'Année')}</div></div>
  <div class="kpis section">
    <div class="kpi"><div class="v">${ts.completed}</div><div class="l">Tâches validées ${label}</div></div>
    <div class="kpi"><div class="v">${ts.rate === null ? '–' : ts.rate + '<small> %</small>'}</div><div class="l">Réalisation des tâches prévues (${ts.plannedDone}/${ts.planned})</div></div>
    <div class="kpi"><div class="v">${fmtDuration(ts.minutes)}</div><div class="l">Travail estimé (tâches validées)</div></div>
    <div class="kpi"><div class="v">${st}<small> j</small></div><div class="l">Série de jours actifs</div></div>
    <div class="kpi"><div class="v">${ts.plannedDone ? Math.round((ts.onTime / ts.plannedDone) * 100) + '<small> %</small>' : '–'}</div><div class="l">Faites à temps</div></div>
    <div class="kpi"><div class="v" style="${ts.overdue ? 'color:var(--bad)' : ''}">${ts.overdue}</div><div class="l">En retard</div></div>
    <div class="kpi"><div class="v">${att.rate}<small> %</small></div><div class="l">Heures de cours manquées (année)</div></div>
    <div class="kpi"><div class="v">${att.pending}</div><div class="l">Justificatifs à remettre</div></div>
  </div>
  <div class="grid two">
    <section class="card"><h2>Tâches validées · 14 derniers jours</h2>${chart}</section>
    <section class="card"><h2>Tâches validées · 8 dernières semaines</h2>${chart2}</section>
  </div>
  <section class="card" style="margin-top:14px"><h2>Avancement par matière</h2>
    ${byCourse.length ? `<div class="table-wrap"><table><thead><tr><th>Matière</th><th class="num">Faites</th><th style="min-width:120px">Avancement</th></tr></thead><tbody>
    ${byCourse.map((r) => `<tr><td><span class="dot" style="background:${esc(r.course.color)}"></span> ${esc(r.course.short)}</td><td class="num">${r.done}/${r.total}</td><td><div class="bar"><i style="width:${Math.round((r.done / r.total) * 100)}%"></i></div></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="muted small">Ajoute des tâches liées à tes matières pour voir ton avancement.</div>'}
  </section>`;
}

export function bind(root, ctx) {
  root.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => ctx.nav(`#/stats?p=${b.dataset.p}`, true); });
  root.querySelectorAll('.chart').forEach((ch) => {
    const tip = ch.querySelector('.tip');
    const show = (r) => {
      tip.textContent = r.dataset.tip; tip.hidden = false;
      tip.style.left = `${r.dataset.cx * 100}%`; tip.style.top = `${r.dataset.cy * 100}%`;
    };
    ch.querySelectorAll('rect.hit').forEach((r) => {
      r.addEventListener('pointerenter', () => show(r));
      r.addEventListener('click', () => show(r));
    });
    ch.addEventListener('pointerleave', () => { tip.hidden = true; });
  });
}
