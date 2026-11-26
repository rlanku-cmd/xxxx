import { esc, toast, confirmDialog } from '../ui.js';
import { addDays, todayISO, academicYear } from '../dates.js';
import { buildICS } from '../ics.js';
import { notificationSupport, requestPermission, show } from '../notify.js';
import { ARTIFACT_MODE } from '../route.js';

export const APP_VERSION = '1.2.0';

export async function saveFile(name, text, mime, preferShare) {
  if (ARTIFACT_MODE) {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl) throw new Error('Enregistrement de fichier indisponible ici.');
    try { await dl.save({ filename: name, data: text }); return 'downloaded'; }
    catch (e) { if (e && e.code === 'declined') return 'aborted'; throw new Error(e && e.message ? e.message : 'échec'); }
  }
  const blob = new Blob([text], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (preferShare && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    }
  } catch (e) { if (e && e.name === 'AbortError') return 'aborted'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return 'downloaded';
}

export function render(ctx) {
  const s = ctx.store.state;
  const st = s.settings;
  const ns = notificationSupport();
  let notifStatus;
  if (!ns.hasAPI) notifStatus = ns.ios && !ns.standalone ? 'Sur iPhone, les notifications ne sont disponibles qu’une fois l’app ajoutée à l’écran d’accueil (iOS 16.4 ou plus récent), puis ouverte depuis l’icône.' : 'Ce navigateur ne gère pas les notifications web.';
  else if (ns.permission === 'denied') notifStatus = 'Notifications refusées. Pour les réactiver sur iPhone : Réglages › Notifications › Planner.';
  else if (ns.permission === 'granted') notifStatus = st.notifications ? 'Activées.' : 'Autorisées mais désactivées dans l’app.';
  else notifStatus = 'Pas encore autorisées.';
  const opt = (v, l, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`;
  return `<div class="page-head"><div><h1>Réglages</h1><div class="sub">Version ${APP_VERSION}${ns.standalone ? ' · app installée' : ''}</div></div></div>
  <div class="grid two">
  <div class="stack">
    <section class="card"><h2>Profil</h2><div class="fields">
      <label class="field"><span>Prénom (affiché dans l'accueil)</span><input type="text" id="s-name" value="${esc(st.name)}" autocomplete="given-name"></label>
      <label class="field"><span>Seuil d'alerte d'absences par matière (%)</span><input type="number" id="s-abs" min="1" max="100" value="${esc(st.absenceAlert)}"></label>
      <label class="field"><span>Apparence</span><select id="s-theme">${opt('auto', 'Automatique (comme l’iPhone)', st.theme)}${opt('light', 'Clair', st.theme)}${opt('dark', 'Sombre', st.theme)}</select></label>
    </div></section>

    ${ARTIFACT_MODE ? `<section class="card"><h2>Rappels</h2><p class="small">Dans cette version (page privée Claude), l'app ne peut ni envoyer de notifications ni créer de fichier calendrier : ces fonctions ont besoin de l'hébergement web classique (GitHub Pages).</p><p class="small muted">En attendant : ouvre l'onglet Aujourd'hui chaque matin, ou ajoute tes rappels importants dans l'app Rappels de l'iPhone.</p></section>` : `<section class="card"><h2>Notifications</h2>
      <p class="small" id="notif-status"><b>État :</b> ${esc(notifStatus)}</p>
      <div class="fields">
        <label class="field"><span>Me prévenir avant un cours / une échéance</span><select id="s-lead">${[5, 10, 15, 30, 60].map((m) => opt(m, `${m} min avant`, st.notifyLeadMin)).join('')}</select></label>
        <div class="row wrap">
          ${st.notifications ? '<button class="btn" id="n-off">Désactiver</button>' : '<button class="btn primary" id="n-on">Activer les notifications</button>'}
          <button class="btn" id="n-test">Envoyer une notification test</button>
        </div>
      </div>
      <p class="small muted">Limite technique : une app web ne peut pas programmer de rappel qui sonne app <b>fermée</b> sans serveur d'envoi. Les rappels ci-dessus fonctionnent quand l'app est ouverte ou vient d'être utilisée. Pour des rappels garantis, exporte ton agenda vers l'app Calendrier (ci-dessous) : ses alertes sont gérées par iOS.</p>
    </section>

    <section class="card"><h2>Rappels dans le Calendrier de l'iPhone</h2>
      <div class="fields">
        <div class="two">
          <label class="field"><span>Période</span><select id="ics-range">${opt('4w', '4 prochaines semaines', '')}${opt('year', 'Jusqu’à la fin de l’année scolaire', 'year')}</select></label>
          <label class="field"><span>Alerte</span><select id="ics-alarm">${[0, 10, 15, 30, 60].map((m) => opt(m, m ? `${m} min avant` : 'Aucune', 15)).join('')}</select></label>
        </div>
        <label class="row small"><input type="checkbox" id="ics-tasks" checked> Inclure les tâches avec échéance</label>
        <div><button class="btn primary" id="ics-export">Exporter (.ics)</button></div>
      </div>
      <p class="small muted">Sur iPhone : choisis « Calendrier » dans le menu de partage (ou ouvre le fichier), puis « Tout ajouter ». Ré-exporte après de gros changements (les doublons sont évités grâce aux identifiants).</p>
    </section>`}
  </div>
  <div class="stack">
    <section class="card"><h2>Sauvegarde des données</h2>
      ${ARTIFACT_MODE ? `<p class="small"><b id="sync-status">${esc(ctx.syncLabel ? ctx.syncLabel() : '')}</b></p><p class="small muted">Tu peux aussi exporter une copie de secours (fichier .json).</p>` : `<p class="small">Tes données sont enregistrées <b>sur cet appareil</b> (à chaque modification).<br><span id="persist-status" class="muted">Vérification du stockage…</span></p>
      <p class="small muted">L'iPhone et l'ordinateur ont chacun leurs propres données : pour transférer, exporte une sauvegarde sur un appareil et importe-la sur l'autre.</p>`}
      <div class="row wrap"><button class="btn primary" id="b-export">Exporter une sauvegarde</button>
        <label class="btn" for="b-import-file">Importer une sauvegarde</label><input type="file" id="b-import-file" accept=".json,application/json" hidden></div>
      ${s.updatedAt ? `<p class="small muted">Dernière modification : ${new Date(s.updatedAt).toLocaleString('fr-BE')}</p>` : ''}
      ${ctx.store.lastError ? `<p class="alert bad small">Erreur d'enregistrement : ${esc(ctx.store.lastError.message)}</p>` : ''}
    </section>

    ${ARTIFACT_MODE ? `<section class="card"><h2>Sur l'iPhone</h2><p class="small">Ouvre cette page depuis l'app Claude (menu › Artifacts), ou dans Safari : Partager › « Sur l'écran d'accueil » pour avoir un raccourci. Il faut être connectée à ton compte Claude.</p></section>` : `<section class="card"><h2>Installer sur l'iPhone</h2>
      <ol class="small" style="padding-left:18px;margin:0">
        <li>Ouvre ce lien dans <b>Safari</b>.</li>
        <li>Touche le bouton <b>Partager</b> (carré avec une flèche).</li>
        <li>Choisis <b>« Sur l'écran d'accueil »</b>, puis <b>Ajouter</b>.</li>
        <li>Lance ensuite le planner depuis son icône : il s'ouvre en plein écran et fonctionne hors ligne.</li>
      </ol>
      <p class="small muted">Important : les données de l'app installée sont séparées de celles de Safari. Commence à l'utiliser depuis l'icône.</p>
    </section>`}

    <section class="card" id="mon-horaire"><h2>Mon horaire</h2>
      ${s.events.some((e) => e.school) ? `<p class="small">Horaire importé${s.settings.programme ? ` : <b>${esc(s.settings.programme)}</b>` : ''} (${s.events.filter((e) => e.school).length} séances, ${s.courses.length} matières). Chaque séance peut être déplacée ou supprimée comme une activité normale.</p>`
        : '<p class="small">Aucun horaire importé. Importe ton fichier d\u2019horaire personnel (<b>.json</b>) : il reste uniquement sur cet appareil.</p>'}
      <label class="btn ${s.events.some((e) => e.school) ? '' : 'primary'}" for="h-import-file">Importer mon fichier d'horaire</label><input type="file" id="h-import-file" accept=".json,application/json" hidden>
      <p class="small muted">Ré-importer le même fichier ne crée pas de doublons et ne touche pas à tes tâches.</p>
    </section>

    <section class="card"><h2>Zone sensible</h2>
      <button class="btn danger" id="b-reset">Tout effacer et repartir de zéro</button>
    </section>
  </div></div>`;
}

export function bind(root, ctx) {
  const { store } = ctx;
  const q = (s) => root.querySelector(s);
  q('#s-name').onchange = (e) => { store.updateSettings({ name: e.target.value.trim() }); toast('Enregistré'); };
  q('#s-abs').onchange = (e) => { const v = Math.max(1, Math.min(100, Number(e.target.value) || 20)); store.updateSettings({ absenceAlert: v }); toast('Enregistré'); };
  q('#s-theme').onchange = (e) => { store.updateSettings({ theme: e.target.value }); };
  if (q('#s-lead')) q('#s-lead').onchange = (e) => { store.updateSettings({ notifyLeadMin: Number(e.target.value) }); toast('Enregistré'); };
  const on = q('#n-on');
  if (on) on.onclick = async () => {
    const p = await requestPermission();
    if (p === 'granted') { store.updateSettings({ notifications: true }); toast('Notifications activées'); }
    else if (p === 'unsupported') toast('Non disponible ici : installe l’app sur l’écran d’accueil d’abord.', 4000);
    else toast('Permission refusée', 3000);
  };
  const off = q('#n-off');
  if (off) off.onclick = () => { store.updateSettings({ notifications: false }); toast('Notifications désactivées'); };
  if (q('#n-test')) q('#n-test').onclick = async () => {
    const ok = await show('Planner', 'Les notifications fonctionnent ✔', 'test-' + Date.now());
    toast(ok ? 'Notification envoyée' : 'Impossible : autorise d’abord les notifications.', 3500);
  };
  if (q('#ics-export')) q('#ics-export').onclick = async () => {
    const today = todayISO();
    const to = q('#ics-range').value === '4w' ? addDays(today, 28) : academicYear(today).end;
    const ics = buildICS(store.state, { from: today, to, alarmMin: Number(q('#ics-alarm').value), includeTasks: q('#ics-tasks').checked });
    const r = await saveFile('planner-agenda.ics', ics, 'text/calendar', ctx.isMobile);
    if (r !== 'aborted') toast('Fichier calendrier prêt');
  };
  q('#b-export').onclick = async () => {
    try {
      const r = await saveFile(`planner-sauvegarde-${todayISO()}.json`, JSON.stringify(store.state, null, 1), 'application/json', ctx.isMobile);
      if (r !== 'aborted') toast('Sauvegarde exportée');
    } catch (e) { toast('Export impossible : ' + e.message, 4000); }
  };
  q('#b-import-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!(await confirmDialog('Importer la sauvegarde', 'Les données actuelles de cet appareil seront remplacées par celles du fichier.', 'Importer'))) return;
      store.replaceAll(obj);
      toast('Sauvegarde importée');
    } catch (err) {
      toast('Import impossible : ' + (err.message || 'fichier invalide'), 4000);
    } finally { e.target.value = ''; }
  };
  q('#h-import-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const added = store.importSchedule(JSON.parse(await f.text()));
      toast(`Horaire importé : ${added.events} séance(s), ${added.courses} matière(s) ajoutée(s)`, 4000);
    } catch (err) {
      toast('Import impossible : ' + (err.message || 'fichier invalide'), 4000);
    } finally { e.target.value = ''; }
  };
  q('#b-reset').onclick = async () => {
    if (!(await confirmDialog('Tout effacer ?', 'Tâches, activités, présences et bilans seront supprimés de cet appareil. Exporte une sauvegarde avant si besoin.', 'Tout effacer', true))) return;
    store.reset();
    toast('Données réinitialisées');
  };
  const ps = q('#persist-status');
  if (!ps) return;
  if (navigator.storage && navigator.storage.persisted) {
    navigator.storage.persisted().then((p) => {
      ps.textContent = p ? 'Stockage persistant accordé : le navigateur ne l’effacera pas automatiquement.' : 'Stockage standard. Sur iPhone, utilise l’app installée sur l’écran d’accueil pour éviter tout effacement automatique, et exporte une sauvegarde de temps en temps.';
    }).catch(() => { ps.textContent = ''; });
  } else ps.textContent = '';
}
