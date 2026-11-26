import { esc, icon, openDialog, toast } from '../ui.js';
import { fmtLong, addDays, fmtDuration, academicYear } from '../dates.js';
import { expandAll } from '../recurrence.js';
import { STATUS } from '../visibility.js';
import { attendanceByCourse, attendanceTotals, absencesList, courseOccurrences, isPast } from '../stats.js';
import { attButtons, taskItem, occStyle } from './parts.js';

const JUSTIF = { a_fournir: ['À fournir', 'warn'], fourni: ['Remis', 'good'], non_requis: ['Non requis', ''], aucun: ['À fournir', 'warn'] };

function bar(rate, alert) {
  const cls = rate >= alert ? 'bad' : rate >= alert * 0.6 ? 'warn' : 'good';
  return `<div class="bar ${cls}" title="${rate} %"><i style="width:${Math.min(100, rate)}%"></i></div>`;
}

export function render(ctx) {
  if (ctx.params.id) return renderDetail(ctx);
  const s = ctx.store.state;
  const tab = ctx.params.tab || 'list';
  const rows = attendanceByCourse(s, ctx.today, ctx.now);
  const alert = Number(s.settings.absenceAlert) || 20;
  const head = `<div class="page-head"><div><h1>Cours</h1><div class="sub">${esc(s.settings.programme || 'Mes matières')}</div></div>
    <button class="btn" data-action="new-course">${icon('plus')}Matière</button></div>
    <div class="tabs"><button class="${tab === 'list' ? 'on' : ''}" data-tab="list">Matières</button><button class="${tab === 'absences' ? 'on' : ''}" data-tab="absences">Présences & justificatifs</button></div>`;
  if (tab === 'absences') return head + renderAbsences(ctx, rows, alert);

  const nextOf = (cid) => courseOccurrences(s, ctx.today, addDays(ctx.today, 240)).find((o) => o.courseId === cid && !isPast(o, ctx.today, ctx.now));
  const card = (c) => {
    const r = rows.find((x) => x.course.id === c.id);
    const open = s.tasks.filter((t) => t.courseId === c.id && !t.done).length;
    const nx = nextOf(c.id);
    return `<div class="card course-card" style="--c:${esc(c.color)}" data-action="open-course" data-id="${esc(c.id)}" role="button" tabindex="0">
      <div class="swatch"></div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700">${esc(c.short || c.name)}</div>
        <div class="small muted">${esc(c.teacher || '')}${c.periods ? ` · ${c.periods} pér.` : ''}${c.ects ? ` · ${c.ects} ECTS` : ''}</div>
        <div class="meta">${c.status === 'dispense' ? '<span class="chip good">Dispensée</span>' : c.status === 'conditionnel' ? '<span class="chip warn">Si test raté</span>' : nx ? `<span>Prochain : ${esc(fmtLong(nx.date))} ${nx.start}</span>` : c.noSchedule ? '<span>Hors horaire (stage)</span>' : '<span>Pas de séance à venir</span>'}
          ${open ? `<span class="chip accent">${open} tâche${open > 1 ? 's' : ''}</span>` : ''}
          ${r && r.absent ? `<span class="chip ${r.rate >= alert ? 'bad' : 'warn'}">${r.absent} abs. · ${r.rate} %</span>` : ''}</div>
      </div></div>`;
  };
  const group = (st, title, hint) => {
    const list = s.courses.filter((c) => (c.status || 'actif') === st);
    return list.length ? `<div class="group-title">${title} · ${list.length}</div>${hint ? `<p class="small muted" style="margin:0 2px 8px">${hint}</p>` : ''}<div class="course-list section">${list.map(card).join('')}</div>` : '';
  };
  if (!s.courses.length) return head + `<div class="card empty">Aucune matière pour l'instant.<br><a href="#/settings">Importer mon horaire</a> ou ajoute une matière avec le bouton « Matière ».</div>`;
  return head + group('actif', 'Je suis ces cours') +
    group('conditionnel', 'Conditionnels', 'Pas encore suivis : leurs séances sont masquées. Ouvre la matière et passe-la en « Je suis ce cours » si besoin.') +
    group('dispense', 'Dispenses');
}

function renderAbsences(ctx, rows, alert) {
  const s = ctx.store.state;
  const tot = attendanceTotals(rows);
  const abs = absencesList(s);
  const recent = courseOccurrences(s, addDays(ctx.today, -21), ctx.today)
    .filter((o) => isPast(o, ctx.today, ctx.now) && !(s.attendance[o.key] && s.attendance[o.key].status)).reverse();
  return `
  <div class="kpis section">
    <div class="kpi"><div class="v">${tot.rate}<small> %</small></div><div class="l">Heures de cours manquées</div></div>
    <div class="kpi"><div class="v">${tot.absent}</div><div class="l">Absences</div></div>
    <div class="kpi"><div class="v" style="${tot.pending ? 'color:var(--warn)' : ''}">${tot.pending}</div><div class="l">Justificatifs à remettre</div></div>
    <div class="kpi"><div class="v">${tot.unmarked}</div><div class="l">Séances non renseignées</div></div>
  </div>
  <p class="small muted">Seuil d'alerte réglé à <b>${alert} %</b> d'absence par matière (modifiable dans Réglages). Vérifie la règle exacte dans le règlement des études de ton établissement.</p>
  ${recent.length ? `<section class="card section"><h2>À renseigner (3 dernières semaines)</h2><ul class="tl">${recent.map((o) => { ctx.occs.set(o.key + '|' + o.date, o); return `<li style="${occStyle(o, s.courses)}"><div class="time">${o.start}<small>${o.end}</small></div><div class="bd"><div class="title">${esc(o.title)}</div><div class="meta">${esc(fmtLong(o.date))}</div>${attButtons(o.key, s.attendance)}</div></li>`; }).join('')}</ul></section>` : ''}
  <section class="card section"><h2>Par matière</h2><div class="table-wrap"><table>
    <thead><tr><th>Matière</th><th class="num">Séances</th><th class="num">Abs.</th><th class="num">Retards</th><th style="min-width:110px">Taux d'absence</th><th class="num">Just. à remettre</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td><span class="dot" style="background:${esc(r.course.color)}"></span> ${esc(r.course.short)}</td><td class="num">${r.held}</td><td class="num">${r.absent}</td><td class="num">${r.late}</td><td>${bar(r.rate, alert)}<span class="small ${r.rate >= alert ? '' : 'muted'}" style="${r.rate >= alert ? 'color:var(--bad);font-weight:700' : ''}">${r.rate} %${r.rate >= alert ? ' · seuil dépassé' : ''}</span></td><td class="num">${r.pending}</td></tr>`).join('')}</tbody>
  </table></div></section>
  <section class="card"><h2>Mes absences</h2>
  ${abs.length ? `<ul class="list">${abs.map(({ key, a, occ }) => `<li class="item"><div class="main" data-action="justif" data-key="${esc(key)}">
    <div class="title">${esc(occ.title)}</div>
    <div class="meta"><span>${esc(fmtLong(occ.date))} · ${occ.start}–${occ.end}</span><span class="chip ${JUSTIF[a.justif || 'a_fournir'][1]}">Justificatif : ${JUSTIF[a.justif || 'a_fournir'][0]}</span>${a.justifDate ? `<span>remis le ${esc(a.justifDate.split('-').reverse().join('/'))}</span>` : ''}${a.justifNote ? `<span>${esc(a.justifNote)}</span>` : ''}</div></div>
    <button class="btn small" data-action="justif" data-key="${esc(key)}">Modifier</button></li>`).join('')}</ul>` : '<div class="empty">Aucune absence enregistrée.</div>'}
  </section>`;
}

function renderDetail(ctx) {
  const s = ctx.store.state;
  const c = s.courses.find((x) => x.id === ctx.params.id);
  if (!c) return '<div class="empty">Matière introuvable. <a href="#/courses">Retour</a></div>';
  const ay = academicYear(ctx.today);
  const occs = expandAll(s.events.filter((e) => e.courseId === c.id), ay.start, ay.end);
  occs.forEach((o) => ctx.occs.set(o.key + '|' + o.date, o));
  const past = occs.filter((o) => isPast(o, ctx.today, ctx.now)).reverse();
  const future = occs.filter((o) => !isPast(o, ctx.today, ctx.now));
  const r = attendanceByCourse(s, ctx.today, ctx.now).find((x) => x.course.id === c.id);
  const tasks = s.tasks.filter((t) => t.courseId === c.id).sort((a, b) => Number(a.done) - Number(b.done) || (a.due || '9').localeCompare(b.due || '9'));
  const totalMin = occs.reduce((a, o) => a + (Number(o.end.slice(0, 2)) * 60 + Number(o.end.slice(3)) - Number(o.start.slice(0, 2)) * 60 - Number(o.start.slice(3))), 0);
  const occLi = (o, att) => `<li style="${occStyle(o, s.courses)}"><div class="time">${o.start}<small>${o.end}</small></div><div class="bd"><div class="title" data-action="edit-occ" data-occ="${esc(o.key + '|' + o.date)}">${esc(fmtLong(o.date))}</div><div class="meta">${esc(o.location || '')}${o.moved ? ' · déplacé' : ''}</div>${att ? attButtons(o.key, s.attendance) : ''}</div></li>`;
  return `<div class="page-head"><div><a href="#/courses" class="small">${icon('left', 'sr-icon')} Cours</a><h1 style="margin-top:4px">${esc(c.short || c.name)}</h1><div class="sub">${esc(c.name)}</div></div>
    <div class="row"><button class="btn" data-action="edit-course" data-id="${esc(c.id)}">Modifier</button><button class="btn primary" data-action="new-task" data-course="${esc(c.id)}">${icon('plus')}Tâche</button></div></div>
  <div class="grid two">
    <div class="stack">
      <section class="card" style="--c:${esc(c.color)};border-top:4px solid var(--c)"><h2>Infos</h2>
        <label class="field" style="margin-bottom:12px"><span>Statut</span><select id="c-status">${Object.entries(STATUS).map(([v, l]) => `<option value="${v}" ${(c.status || 'actif') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        ${(c.status || 'actif') !== 'actif' ? `<p class="small alert" style="margin:0 0 12px">${c.status === 'dispense' ? 'Matière dispensée' : 'Matière pas encore suivie'} : ses séances n'apparaissent ni dans l'agenda, ni dans les statistiques, ni dans les rappels.</p>` : ''}
        <dl class="kv">
        ${c.code ? `<dt>Code</dt><dd>${esc(c.code)}</dd>` : ''}${c.ue ? `<dt>UE</dt><dd>${esc(c.ue)}</dd>` : ''}
        ${c.teacher ? `<dt>Chargé·e de cours</dt><dd>${esc(c.teacher)}</dd>` : ''}
        <dt>Volume</dt><dd>${c.periods ? `${c.periods} périodes` : '—'}${occs.length ? ` · ${occs.length} séances à l'horaire (${fmtDuration(totalMin)})` : ''}</dd>
        <dt>ECTS</dt><dd>${c.ects ?? '<span class="muted">à compléter</span>'}</dd>
        ${r ? `<dt>Absences</dt><dd>${r.absent} sur ${r.held} séances passées · ${r.rate} %</dd>` : ''}
        ${c.notes ? `<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(c.notes)}</dd>` : ''}
      </dl></section>
      <section class="card"><h2>Tâches (${tasks.filter((t) => !t.done).length} à faire)</h2>${tasks.length ? `<ul class="list">${tasks.map((t) => taskItem(t, ctx)).join('')}</ul>` : '<div class="muted small">Aucune tâche pour cette matière.</div>'}</section>
    </div>
    <div class="stack">
      <section class="card"><h2>Prochaines séances</h2>${future.length ? `<ul class="tl">${future.slice(0, 6).map((o) => occLi(o, false)).join('')}</ul>${future.length > 6 ? `<p class="small muted">+ ${future.length - 6} autres séances</p>` : ''}` : '<div class="muted small">Aucune séance à venir.</div>'}</section>
      <section class="card"><h2>Séances passées · présence</h2>${past.length ? `<ul class="tl">${past.map((o) => occLi(o, true)).join('')}</ul>` : '<div class="muted small">Pas encore de séance passée.</div>'}</section>
    </div>
  </div>`;
}

export function bind(root, ctx) {
  root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => ctx.nav(`#/courses?tab=${b.dataset.tab}`, true); });
  root.querySelectorAll('[data-action=open-course]').forEach((el) => {
    el.onclick = () => ctx.nav(`#/courses?id=${el.dataset.id}`);
    el.onkeydown = (e) => { if (e.key === 'Enter') el.click(); };
  });
  const cs = root.querySelector('#c-status');
  if (cs) cs.onchange = () => {
    ctx.store.updateCourse(ctx.params.id, { status: cs.value });
    toast(cs.value === 'actif' ? 'Séances ajoutées à ton agenda' : 'Séances masquées de ton agenda');
  };
  const ec = root.querySelector('[data-action=edit-course]');
  if (ec) ec.onclick = () => courseDialog(ctx.store, ctx.store.state.courses.find((c) => c.id === ec.dataset.id));
  const nc = root.querySelector('[data-action=new-course]');
  if (nc) nc.onclick = () => courseDialog(ctx.store, null);
}

export async function courseDialog(store, c) {
  const x = c || { name: '', short: '', teacher: '', periods: '', ects: '', color: '#5b6b7c', notes: '' };
  const r = await openDialog({
    title: c ? 'Modifier la matière' : 'Nouvelle matière',
    body: `<div class="fields">
      <label class="field"><span>Nom complet</span><input type="text" name="name" value="${esc(x.name)}"></label>
      <div class="two"><label class="field"><span>Nom court</span><input type="text" name="short" value="${esc(x.short)}"></label>
      <label class="field"><span>Couleur</span><input type="color" name="color" value="${esc(x.color)}" style="height:42px;width:100%"></label></div>
      <label class="field"><span>Chargé·e de cours</span><input type="text" name="teacher" value="${esc(x.teacher || '')}"></label>
      <div class="two"><label class="field"><span>Périodes</span><input type="number" name="periods" value="${esc(x.periods ?? '')}"></label>
      <label class="field"><span>ECTS</span><input type="number" name="ects" value="${esc(x.ects ?? '')}"></label></div>
      <label class="field"><span>Notes (contacts, critères d'évaluation…)</span><textarea name="notes">${esc(x.notes || '')}</textarea></label></div>`,
    buttons: [{ label: 'Annuler', value: 'cancel' }, { label: 'Enregistrer', value: 'save', cls: 'primary' }],
    onOpen: (dlg) => { dlg.querySelector('form').dataset.validate = '1'; dlg._validate = (d) => (!d.name.trim() ? 'Le nom est obligatoire.' : null); },
  });
  if (!r) return;
  const d = r.data;
  const patch = { name: d.name.trim(), short: d.short.trim() || d.name.trim(), color: d.color, teacher: d.teacher, periods: Number(d.periods) || 0, ects: d.ects === '' ? null : Number(d.ects), notes: d.notes };
  if (c) store.updateCourse(c.id, patch); else store.addCourse(patch);
  toast('Matière enregistrée');
}
