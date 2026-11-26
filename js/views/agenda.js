// Agenda : vues Jour / Semaine / Mois, glisser-déposer pour déplacer, appui sur un créneau vide pour créer.
import { esc, icon, eventDialog, choiceDialog, toast } from '../ui.js';
import { addDays, startOfWeek, addMonths, fmtMonth, fmtLong, dayShort, parseISO, toISO, toMin, fromMin, isoWeekNumber, fmtDM } from '../dates.js';
import { expandAll } from '../recurrence.js';
import { occStyle } from './parts.js';
import { visibleEvents } from '../visibility.js';

const HOUR = 48;
const VIEW_KEY = 'planner.agendaView';

function getView(params, ctx) {
  if (params.v) { try { localStorage.setItem(VIEW_KEY, params.v); } catch { /* */ } return params.v; }
  try { const v = localStorage.getItem(VIEW_KEY); if (v) return v; } catch { /* */ }
  return ctx.isMobile ? 'day' : 'week';
}

// Répartit les événements qui se chevauchent en colonnes
function layout(occs) {
  const items = occs.map((o) => ({ o, s: toMin(o.start), e: toMin(o.end), lane: 0, lanes: 1 }));
  items.sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], clusterEnd = -1;
  const flush = () => {
    const lanesEnd = [];
    for (const it of cluster) {
      let l = lanesEnd.findIndex((end) => end <= it.s);
      if (l === -1) { l = lanesEnd.length; lanesEnd.push(it.e); } else lanesEnd[l] = it.e;
      it.lane = l;
    }
    cluster.forEach((it) => { it.lanes = lanesEnd.length; });
    cluster = [];
  };
  for (const it of items) {
    if (it.s >= clusterEnd && cluster.length) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return items;
}

function timeGrid(ctx, days) {
  const s = ctx.store.state;
  const occs = expandAll(visibleEvents(s), days[0], days[days.length - 1]);
  let h0 = Number(s.settings.dayStart) || 7, h1 = Number(s.settings.dayEnd) || 22;
  for (const o of occs) { h0 = Math.min(h0, Math.floor(toMin(o.start) / 60)); h1 = Math.max(h1, Math.ceil(toMin(o.end) / 60)); }
  ctx.grid = { h0, h1, days };
  const cols = `grid-template-columns: 44px repeat(${days.length}, minmax(0, 1fr))`;
  const height = (h1 - h0) * HOUR;
  const tasksDue = (d) => s.tasks.filter((t) => !t.done && t.due === d).length;
  const head = `<div class="cal-head" style="${cols}"><div></div>${days.map((d) => {
    const n = tasksDue(d);
    return `<div class="${d === ctx.today ? 'today' : ''}" data-action="goto-day" data-d="${d}">${dayShort(d)}<b>${parseISO(d).getDate()}</b>${n ? `<span class="small" style="color:var(--accent)">${n} tâche${n > 1 ? 's' : ''}</span>` : ''}</div>`;
  }).join('')}</div>`;
  const hours = [];
  for (let h = h0; h <= h1; h++) hours.push(`<span style="top:${(h - h0) * HOUR}px">${h}h</span>`);
  const lines = [];
  for (let h = h0; h < h1; h++) lines.push(`<div class="hl" style="top:${(h - h0) * HOUR}px"></div><div class="hl half" style="top:${(h - h0) * HOUR + HOUR / 2}px"></div>`);
  const colsHtml = days.map((d) => {
    const dayOccs = occs.filter((o) => o.date === d);
    const evs = layout(dayOccs).map(({ o, s: st, e, lane, lanes }) => {
      const id = o.key + '|' + o.date;
      ctx.occs.set(id, o);
      const top = ((st - h0 * 60) / 60) * HOUR;
      const hgt = Math.max(18, ((e - st) / 60) * HOUR - 2);
      const w = 100 / lanes;
      const a = s.attendance[o.key];
      return `<div class="ev ${o.distanciel ? 'dist' : ''} ${a && a.status === 'absent' ? 'absent' : ''}" data-occ="${esc(id)}" role="button" tabindex="0"
        style="${occStyle(o, s.courses)};top:${top}px;height:${hgt}px;left:calc(${lane * w}% + 2px);width:calc(${w}% - 4px);right:auto"
        aria-label="${esc(o.title)}, ${o.start} à ${o.end}">
        <b>${esc(o.title)}</b>${hgt > 30 ? `<span class="t">${o.start}–${o.end}${o.recurring ? ' ↻' : ''}</span>` : ''}${hgt > 52 && o.location ? `<div class="t">${esc(o.location)}</div>` : ''}</div>`;
    }).join('');
    let now = '';
    if (d === ctx.today) {
      const m = toMin(ctx.now);
      if (m >= h0 * 60 && m <= h1 * 60) now = `<div class="now-line" style="top:${((m - h0 * 60) / 60) * HOUR}px"></div>`;
    }
    return `<div class="cal-col ${d === ctx.today ? 'today' : ''}" data-d="${d}" style="height:${height}px">${lines.join('')}${now}${evs}</div>`;
  }).join('');
  return `<div class="cal ${days.length === 7 ? 'week7' : ''}">${head}<div class="cal-scroll"><div class="cal-body" style="${cols}"><div class="cal-hours" style="height:${height}px">${hours.join('')}</div>${colsHtml}</div></div></div>`;
}

function monthGrid(ctx, d) {
  const s = ctx.store.state;
  const first = d.slice(0, 8) + '01';
  const start = startOfWeek(first);
  const last = toISO(new Date(parseISO(first).getFullYear(), parseISO(first).getMonth() + 1, 0));
  const end = addDays(startOfWeek(last), 6);
  const occs = expandAll(visibleEvents(s), start, end);
  const cells = [];
  for (let x = start; x <= end; x = addDays(x, 1)) {
    const list = occs.filter((o) => o.date === x);
    const nt = s.tasks.filter((t) => !t.done && t.due === x).length;
    cells.push(`<div class="md ${x.slice(0, 7) !== d.slice(0, 7) ? 'out' : ''} ${x === ctx.today ? 'today' : ''}" data-action="goto-day" data-d="${x}">
      <span class="n">${parseISO(x).getDate()}</span>${nt ? ` <span class="small" style="color:var(--accent);font-weight:700">· ${nt}✓</span>` : ''}
      ${list.slice(0, 3).map((o) => `<div class="e" style="${occStyle(o, s.courses)}">${o.start} ${esc(o.title)}</div>`).join('')}
      ${list.length > 3 ? `<div class="more">+${list.length - 3}</div>` : ''}
      <div class="dots">${list.slice(0, 6).map((o) => `<i style="${occStyle(o, s.courses)}"></i>`).join('')}</div></div>`);
  }
  const heads = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((x) => `<div class="mh">${x}</div>`).join('');
  return `<div class="cal"><div class="month">${heads}${cells.join('')}</div></div>`;
}

export function render(ctx) {
  const v = getView(ctx.params, ctx);
  const d = ctx.params.d || ctx.today;
  ctx.agenda = { v, d };
  let label, body;
  if (v === 'month') { label = fmtMonth(d); body = monthGrid(ctx, d); }
  else if (v === 'day') { label = fmtLong(d); body = timeGrid(ctx, [d]); }
  else {
    const m = startOfWeek(d);
    label = `Sem. ${isoWeekNumber(m)} · ${fmtDM(m)} – ${fmtDM(addDays(m, 6))}`;
    body = timeGrid(ctx, Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  }
  const seg = (val, l) => `<button class="${v === val ? 'on' : ''}" data-action="view" data-v="${val}">${l}</button>`;
  return `<div class="agenda-bar">
      <button class="btn icon" data-action="prev" aria-label="Précédent">${icon('left')}</button>
      <button class="btn small" data-action="today">Aujourd'hui</button>
      <button class="btn icon" data-action="next" aria-label="Suivant">${icon('right')}</button>
      <div class="label">${esc(label.replace(/^./, (c) => c.toUpperCase()))}</div>
      <div class="seg">${seg('day', 'Jour')}${seg('week', 'Semaine')}${seg('month', 'Mois')}</div>
    </div>
    ${body}
    <p class="small muted" style="margin-top:8px">${ctx.isMobile ? 'Maintiens le doigt sur une activité puis fais-la glisser pour la déplacer. Touche un créneau libre pour ajouter.' : 'Glisse une activité pour la déplacer. Clique sur un créneau libre pour ajouter.'}</p>`;
}

export function bind(root, ctx) {
  const { v, d } = ctx.agenda;
  const go = (nd, nv = v) => ctx.nav(`#/agenda?v=${nv}&d=${nd}`);
  root.querySelector('[data-action=prev]').onclick = () => go(v === 'month' ? addMonths(d, -1) : addDays(d, v === 'week' ? -7 : -1));
  root.querySelector('[data-action=next]').onclick = () => go(v === 'month' ? addMonths(d, 1) : addDays(d, v === 'week' ? 7 : 1));
  root.querySelector('[data-action=today]').onclick = () => go(ctx.today);
  root.querySelectorAll('[data-action=view]').forEach((b) => { b.onclick = () => go(d, b.dataset.v); });
  root.querySelectorAll('[data-action=goto-day]').forEach((b) => { b.onclick = () => go(b.dataset.d, 'day'); });

  const scroller = root.querySelector('.cal-scroll');
  if (scroller) {
    // Faire défiler vers le début de journée utile (8h ou maintenant)
    const { h0 } = ctx.grid;
    const target = d === ctx.today ? Math.max(0, toMin(ctx.now) / 60 - 2) : 8;
    if (!ctx.keepScroll) scroller.scrollTop = Math.max(0, (target - h0) * HOUR);
    else scroller.scrollTop = ctx.keepScroll;
    scroller.addEventListener('scroll', () => { ctx.agendaScroll = scroller.scrollTop; }, { passive: true });

    // Appui sur un créneau vide : nouvelle activité
    root.querySelectorAll('.cal-col').forEach((col) => {
      col.addEventListener('click', (e) => {
        if (e.target !== col && !e.target.classList.contains('hl')) return;
        const rect = col.getBoundingClientRect();
        const min = Math.floor(((e.clientY - rect.top) / HOUR) * 60 / 30) * 30 + ctx.grid.h0 * 60;
        eventDialog(ctx.store, null, { date: col.dataset.d, start: fromMin(min), end: fromMin(Math.min(min + 60, 23 * 60 + 59)) });
      });
    });
    setupDrag(root, ctx, scroller);
  }
}

function setupDrag(root, ctx, scroller) {
  const cols = [...root.querySelectorAll('.cal-col')];
  let st = null;

  const targetFor = (x, y) => {
    let col = cols.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; });
    if (!col) col = x < cols[0].getBoundingClientRect().left ? cols[0] : cols[cols.length - 1];
    const r = col.getBoundingClientRect();
    const dur = toMin(st.occ.end) - toMin(st.occ.start);
    let min = ctx.grid.h0 * 60 + ((y - r.top - st.grabY) / HOUR) * 60;
    min = Math.round(min / 15) * 15;
    min = Math.max(0, Math.min(min, 24 * 60 - dur - 1));
    return { col, date: col.dataset.d, start: fromMin(min), end: fromMin(min + dur), min };
  };

  const begin = () => {
    st.started = true;
    st.el.classList.add('dragging');
    const g = st.el.cloneNode(true);
    g.classList.remove('dragging');
    g.classList.add('ghost');
    st.ghost = g;
    if (navigator.vibrate) try { navigator.vibrate(12); } catch { /* */ }
  };

  const onMove = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    const dist = Math.hypot(dx, dy);
    if (!st.started) {
      if (st.touch) { if (dist > 10) cancel(); return; }
      if (dist < 5) return;
      begin();
    }
    e.preventDefault();
    const t = targetFor(e.clientX, e.clientY);
    st.target = t;
    if (st.ghost.parentNode !== t.col) t.col.appendChild(st.ghost);
    st.ghost.style.top = `${((t.min - ctx.grid.h0 * 60) / 60) * HOUR}px`;
    st.ghost.style.left = '2px'; st.ghost.style.width = 'calc(100% - 4px)';
    const tt = st.ghost.querySelector('.t');
    if (tt) tt.textContent = `${t.start}–${t.end}`;
    cols.forEach((c) => c.classList.toggle('drop-target', c === t.col));
    // défilement automatique près des bords
    const sr = scroller.getBoundingClientRect();
    if (e.clientY > sr.bottom - 40) scroller.scrollTop += 10;
    else if (e.clientY < sr.top + 40) scroller.scrollTop -= 10;
  };

  const cleanup = () => {
    if (!st) return;
    clearTimeout(st.timer);
    st.el.classList.remove('dragging', 'lifted');
    if (st.ghost) st.ghost.remove();
    cols.forEach((c) => c.classList.remove('drop-target'));
    try { st.el.releasePointerCapture(st.id); } catch { /* */ }
    st = null;
  };
  const cancel = () => { if (st) { st.cancelled = true; cleanup(); } };

  const onUp = async (e) => {
    if (!st || e.pointerId !== st.id) return;
    const { started, occ, target, cancelled } = st;
    const elapsed = Date.now() - st.t0;
    cleanup();
    if (cancelled) return;
    if (!started) { if (elapsed < 600) eventDialog(ctx.store, occ); return; }
    if (!target || (target.date === occ.date && target.start === occ.start)) return;
    let scope = 'one';
    if (occ.recurring) {
      scope = await choiceDialog('Déplacer une activité récurrente', `Déplacer « ${occ.title} » au ${fmtLong(target.date)} à ${target.start} :`, [
        { label: 'Cette fois seulement', value: 'one', cls: 'primary' }, { label: 'Toute la série', value: 'all' }]);
      if (!scope) return;
    }
    ctx.keepScroll = scroller.scrollTop;
    ctx.store.moveEvent(occ.eventId, occ.origDate, { date: target.date, start: target.start, end: target.end }, scope);
    toast(`Déplacé : ${fmtLong(target.date)}, ${target.start}`);
  };

  root.querySelectorAll('.ev[data-occ]').forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const occ = ctx.occs.get(el.dataset.occ);
      if (!occ) return;
      const r = el.getBoundingClientRect();
      st = { id: e.pointerId, el, occ, x0: e.clientX, y0: e.clientY, grabY: e.clientY - r.top, touch: e.pointerType !== 'mouse', started: false, t0: Date.now() };
      try { el.setPointerCapture(e.pointerId); } catch { /* */ }
      if (st.touch) st.timer = setTimeout(() => { if (st && !st.started) { el.classList.add('lifted'); begin(); } }, 320);
      if (e.pointerType === 'mouse') e.preventDefault();
    });
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); eventDialog(ctx.store, ctx.occs.get(el.dataset.occ)); } });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
