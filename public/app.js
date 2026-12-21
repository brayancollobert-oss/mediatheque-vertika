// Médiathèque Vertika — interface
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tc = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); const r = s - m * 60; return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0').replace('.', ',')}`; };
const dur = s => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const api = async (url, opt = {}) => { const r = await fetch(url, { headers: { 'content-type': 'application/json' }, ...opt, body: opt.body ? JSON.stringify(opt.body) : undefined }); return r.json(); };
function toast(msg, ms = 3800) { const t = $('#toast'); t.innerHTML = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); }

const S = { view: 'motions', cat: null, dir: null, q: '', sort: 'cat', cat_: null, reqs: [], item: null, ver: null };
const TYPES_MOTION = ['Texte / sous-titres', 'Timing', 'Animation', 'Couleurs / style', 'Voix / son', 'Couper / raccourcir', 'Image / clip', 'Autre'];
const TYPES_CLIP = ['À utiliser dans un reel', 'Passage à couper', 'Ralenti', 'Recadrer', 'Autre'];

// ------------------------------------------------------------------ chargement
async function load(rescan) {
  S.cat_ = rescan ? await api('/api/rescan', { method: 'POST' }) : await api('/api/catalog');
  S.reqs = await api('/api/requests');
  await loadSfx().catch(() => {});
  await loadGifs().catch(() => {});
  D.folders = (await api('/api/dossiers').catch(() => ({}))).folders || [];
  counts(); renderCats(); render(); proxyStatus(S.cat_.proxy);
}
function counts() {
  $('#n-motions').textContent = S.cat_.motions.length;
  $('#n-clips').textContent = S.cat_.clips.length;
  const open = S.reqs.filter(r => r.status !== 'faite').length;
  const e = $('#n-req'); e.textContent = open || ''; e.classList.toggle('hot', open > 0);
}
const items = () => S.view === 'clips' ? S.cat_.clips : S.cat_.motions;
const cats = () => (S.view === 'clips' ? S.cat_.clipCats : S.cat_.motionCats).filter(c => items().some(i => i.category === c));
const ver = it => it.versions.find(v => v.id === it.defaultVersion) || it.versions[0];
const openReqs = it => S.reqs.filter(r => r.itemId === it.id && r.status !== 'faite').length;

function renderCats() {
  const box = $('#cats');
  if (S.view === 'requests' || S.view === 'montage') { box.innerHTML = ''; return; }
  if (S.view === 'sfx') { box.innerHTML = `<div class="lbl">Catégories</div><button data-cat="" class="${!S.cat ? 'on' : ''}">Tout <span>${FX.list.length}</span></button><button data-cat="${FAVCAT}" class="fav-cat ${S.cat === FAVCAT ? 'on' : ''}">${FAVCAT} <span>${nFav()}</span></button>` + sfxCats().map(c => `<button data-cat="${esc(c)}" class="${S.cat === c ? 'on' : ''}">${esc(c)} <span>${FX.list.filter(x => x.cat === c).length}</span></button>`).join(''); return; }
  if (S.view === 'gifs') { box.innerHTML = `<div class="lbl">Catégories</div><button data-cat="" class="${!S.cat ? 'on' : ''}">Tout <span>${GX.list.length}</span></button><button data-cat="${FAVCAT}" class="fav-cat ${S.cat === FAVCAT ? 'on' : ''}">${FAVCAT} <span>${nGifFav()}</span></button>` + gifCats().map(c => `<button data-cat="${esc(c)}" class="${S.cat === c ? 'on' : ''}">${esc(c)} <span>${GX.list.filter(x => x.cat === c).length}</span></button>`).join(''); return; }
  box.innerHTML = `<div class="lbl">Catégories</div><button data-cat="" class="${!S.cat && !S.dir ? 'on' : ''}">Tout <span>${items().length}</span></button>` +
    cats().map(c => `<button data-cat="${esc(c)}" class="${S.cat === c ? 'on' : ''}">${esc(c)} <span>${items().filter(i => i.category === c).length}</span></button>`).join('') +
    `<div class="lbl dir-lbl" data-dirdrop="">Mes dossiers<button class="dir-add" data-dirnew="" title="Nouveau dossier">+</button></div>` +
    (dirKids(null).length ? dirTree(null, 0) : `<div class="dir-empty">Crée un dossier avec <b>+</b>, puis glisse des vidéos dessus.</div>`);
}
function card(it) {
  const v = ver(it); const n = openReqs(it);
  const badges = [];
  if (it.versions.length > 1) badges.push(`<span class="badge t">${it.versions.length} versions</span>`);
  if (it.tag && it.kind === 'clip') badges.push(`<span class="badge">${esc(it.tag)}</span>`);
  const fd = !S.dir && dirOf(it.id); if (fd) badges.push(`<span class="badge d">📁 ${esc(fd.name)}</span>`);
  if (n) badges.push(`<span class="badge w">${n} demande${n > 1 ? 's' : ''}</span>`);
  const meta = it.kind === 'motion' ? `${esc(v.label)} · ${day(it.date)}` : `${v.w}×${v.h} · ${day(it.date)}`;
  return `<button class="card" draggable="true" data-id="${it.id}">
    <div class="th"><div class="bgb" style="background-image:url(/thumb/${v.id}.jpg)"></div>
      <img loading="lazy" src="/thumb/${v.id}.jpg" onload="this.classList.add('ok')" alt="">
      <div class="play"><i><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></i></div>
      <div class="badges">${badges.join('')}</div><span class="dur">${dur(v.dur)}</span>${it.mine ? `<span class="cdel" data-delclip="${it.id}" title="Supprimer ce clip">✕</span>` : ''}</div>
    <div class="info"><div class="ti">${esc(it.title)}</div><div class="me">${meta}</div></div></button>`;
}
function render() {
  const grid = $('#grid');
  $('#view-title').textContent = { motions: 'Motions', clips: 'Clips de grimpe', requests: 'Demandes de changement', montage: 'Monter une vidéo', sfx: 'Bruitages', gifs: 'GIF' }[S.view];
  $('.tools').style.visibility = S.view === 'requests' || S.view === 'montage' ? 'hidden' : '';
  $('#sort').style.display = S.view === 'sfx' || S.view === 'gifs' ? 'none' : '';
  if (S.view === 'sfx') return renderSfxLib();
  if (S.view === 'gifs') return renderGifLib();
  if (S.view === 'requests') return renderReqs();
  if (S.view === 'montage') return renderMontage();
  $('#sort').options[0].textContent = S.dir ? 'Mon ordre' : 'Par catégorie';
  if (S.dir && !D.folders.some(f => f.id === S.dir && f.view === S.view)) S.dir = null;
  if (S.dir) return renderDir();
  const q = S.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let list = items().filter(i => (!S.cat || i.category === S.cat) &&
    (!q || (i.title + ' ' + i.category + ' ' + (i.tag || '') + ' ' + i.name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q)));
  const cls = S.view === 'clips' ? 'grid clips' : 'grid';
  const drop = S.view === 'clips' ? clipDrop() : '';
  if (!list.length) { grid.innerHTML = drop + `<div class="empty">Rien ne correspond.</div>`; return; }
  if (S.sort === 'cat') {
    list.sort((a, b) => b.date - a.date);
    grid.innerHTML = cats().filter(c => list.some(i => i.category === c)).map(c => {
      const l = list.filter(i => i.category === c);
      return `<div class="group"><h2>${esc(c)} <span>${l.length}</span></h2><div class="${cls}">${l.map(card).join('')}</div></div>`;
    }).join('');
    grid.insertAdjacentHTML('afterbegin', drop);
  } else {
    const f = { new: (a, b) => b.date - a.date, old: (a, b) => a.date - b.date, az: (a, b) => a.title.localeCompare(b.title, 'fr') }[S.sort];
    grid.innerHTML = drop + `<div class="${cls}">${list.sort(f).map(card).join('')}</div>`;
  }
}
function renderReqs() {
  const grid = $('#grid');
  if (!S.reqs.length) { grid.innerHTML = `<div class="empty">Aucune demande pour l'instant.<br>Ouvre un motion, sélectionne un passage et écris ce que tu veux changer.</div>`; return; }
  const open = S.reqs.filter(r => r.status !== 'faite');
  grid.innerHTML = `<div class="reqs"><div class="req-top"><span class="muted">${open.length} à faire · ${S.reqs.length - open.length} faite(s)</span><span class="grow"></span>
    ${open.length ? `<button class="ghost sm" id="copy-all"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></svg>Copier toutes les demandes à faire</button>` : ''}</div>` +
    S.reqs.map(r => r.kind === 'montage' ? reqMontage(r) : `<div class="req ${r.status === 'faite' ? 'done' : ''}" data-rid="${r.id}">
      ${r.image ? `<img src="/demandes/${r.id}/capture.png" data-act="goto" alt="">` : '<div></div>'}
      <div><div class="rh"><b>${esc(r.title)}</b>${r.versionLabel && r.kind === 'motion' ? `<span class="badge t">${esc(r.versionLabel)}</span>` : ''}
        <span class="status ${r.status === 'faite' ? 'done' : r.status === 'en cours' ? 'wip' : ''}">${r.status === 'en cours' ? '⏳ Claude s\'en occupe' : r.status === 'à faire' ? 'en attente de Claude' : '✓ faite'}</span></div>
        <div class="tcs">${r.t1 > r.t0 ? `${tc(r.t0)} → ${tc(r.t1)}` : tc(r.t0)}${r.pins?.length ? ` · ${r.pins.length} repère(s)` : ''}${r.types?.length ? ' · ' + esc(r.types.join(', ')) : ''}</div>
        ${(r.rushChanges || []).map(x => `<div class="mt-rr"><b>Rush ${x.n}. ${esc(x.title)}</b> <span>${x.segs.map(g => `${tc(g[0])} → ${tc(g[1])}`).join(', ')}</span>
          ${x.change ? `<div><i>Changement</i>${esc(x.change)}</div>` : ''}${x.replace ? `<div><i>Remplacer par</i>${esc(x.replace.title)}</div>` : ''}</div>`).join('')}
        ${r.text || (!r.rushChanges?.length && !r.sfx?.length && !r.gifs?.length) ? `<div class="txt">${esc(r.text || '(sans texte)')}</div>` : ''}
        ${r.marks?.length ? `<div class="ins-sub">📍 Sur la barre : ${r.marks.map((m, k) => `<b>${k + 1}.</b> ${m.t1 != null ? `${tc(m.t)} → ${tc(m.t1)}` : tc(m.t)}${m.note ? ' — ' + esc(m.note) : ''}`).join(' · ')}</div>` : ''}
        ${r.gifs?.length ? `<div class="ins-sub">🎞 GIF : ${r.gifs.map(x => `<b>${esc(x.name)}</b> à ${tc(x.t)} (${String(x.dur).replace('.', ',')} s, ${esc(x.pos)}, ${x.size} %)${x.note ? ' — ' + esc(x.note) : ''}`).join(' · ')}</div>` : ''}
        ${r.sfx?.length ? `<div class="ins-sub">🔊 Bruitages : ${r.sfx.map(x => `<b>${esc(x.name)}</b> à ${tc(x.t)}${x.vol !== 1 ? ` (${Math.round(x.vol * 100)} %)` : ''}${x.note ? ' — ' + esc(x.note) : ''}`).join(' · ')}</div>` : ''}
        ${(r.inserts || []).map(x => `<div class="ins-sub">➕ À intégrer : <b>${esc(x.title)}</b> · ${x.t1 > x.t0 ? `${tc(x.t0)} → ${tc(x.t1)}` : 'tout le clip'}${x.note ? ' — ' + esc(x.note) : ''}</div>`).join('')}
        ${r.reponse ? `<div class="answer"><b>Réponse de Claude</b>${esc(r.reponse)}${r.sortie ? `<button class="ghost sm" data-act="out">Voir le résultat</button>` : ''}</div>` : ''}
        <div class="sub">${new Date(r.created).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</div>
        ${claudeLine(r)}
        <div class="acts">
          ${claudeBtns(r)}
          <button class="ghost sm" data-act="copy">Copier pour Claude</button>
          <button class="ghost sm" data-act="goto">Voir le passage</button>
          <button class="ghost sm" data-act="toggle">${r.status === 'faite' ? 'Remettre à faire' : 'Marquer comme faite'}</button>
          <button class="ghost sm" data-act="del">Supprimer</button>
        </div></div></div>`).join('') + '</div>';
}
const statusTag = r => `<span class="status ${r.status === 'faite' ? 'done' : r.status === 'en cours' ? 'wip' : ''}">${r.status === 'en cours' ? '⏳ Claude s\'en occupe' : r.status === 'à faire' ? 'en attente de Claude' : '✓ faite'}</span>`;
function reqMontage(r) {
  const rs = r.rushes || [];
  const tot = rs.reduce((a, x) => a + (x.t1 > x.t0 ? x.t1 - x.t0 : (x.dur || 0)), 0);
  return `<div class="req ${r.status === 'faite' ? 'done' : ''}" data-rid="${r.id}">
    <div class="mt-thumbs">${rs.slice(0, 9).map(x => `<img src="/thumb/${x.fileId}.jpg" alt="" title="${esc(x.title)}">`).join('')}</div>
    <div><div class="rh"><span class="badge mk">Montage</span><b>${esc(r.title)}</b>${statusTag(r)}</div>
      <div class="tcs">${rs.length} rush${rs.length > 1 ? 'es' : ''} · ≈ ${dur(tot)} d'images</div>
      ${rs.map((x, i) => `<div class="mt-rr"><b>${i + 1}. ${esc(x.title)}</b> <span>${x.t1 > x.t0 ? `${tc(x.t0)} → ${tc(x.t1)}` : 'tout le clip'}</span>
        ${x.script ? `<div><i>Voix off</i>${esc(x.script)}</div>` : ''}${x.consigne || x.note ? `<div><i>Consigne</i>${esc(x.consigne || x.note)}</div>` : ''}${x.gifs?.length ? `<div><i>GIF</i>${x.gifs.map(g => `${esc(g.name)} (${g.when === 'tout' ? 'tout le plan' : g.when}, ${esc(g.pos)}, ${g.size} %)`).join(' · ')}</div>` : ''}</div>`).join('')}
      ${r.audio ? `<div class="mt-lbl">Audio de voix off · ${dur(r.audio.dur)}</div><audio class="mt-aud" controls preload="none" src="/audio/${r.audio.id}"></audio>` : ''}
      ${r.script ? `<div class="mt-lbl">${r.audio ? 'Texte de l\'audio' : 'Script de la voix off'}</div><div class="txt">${esc(r.script)}</div>` : ''}
      ${r.consignes ? `<div class="mt-lbl">Consignes pour toute la vidéo</div><div class="txt">${esc(r.consignes)}</div>` : ''}
      ${r.reponse ? `<div class="answer"><b>Réponse de Claude</b>${esc(r.reponse)}${r.sortie ? `<button class="ghost sm" data-act="out">Voir le résultat</button>` : ''}</div>` : ''}
      <div class="sub">${new Date(r.created).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</div>
      ${claudeLine(r)}
      <div class="acts">
        ${claudeBtns(r)}
          <button class="ghost sm" data-act="copy">Copier pour Claude</button>
        <button class="ghost sm" data-act="reuse">Reprendre dans « Monter une vidéo »</button>
        <button class="ghost sm" data-act="toggle">${r.status === 'faite' ? 'Remettre à faire' : 'Marquer comme faite'}</button>
        <button class="ghost sm" data-act="del">Supprimer</button>
      </div></div></div>`;
}
function proxyStatus(p) {
  const el = $('#proxy');
  if (!p || !p.total || p.done >= p.total) { el.innerHTML = p?.total ? '✓ Toutes les vidéos sont prêtes' : ''; return; }
  el.innerHTML = `Préparation des vidéos 4K pour une lecture fluide : ${p.done}/${p.total}<div class="bar"><i style="width:${100 * p.done / p.total}%"></i></div>`;
}
// mise à jour automatique : dès qu'un rendu apparaît ou change, la médiathèque se recharge seule
setInterval(async () => {
  const st = await api('/api/status').catch(() => null); if (!st) return;
  // l'interface a été améliorée : on recharge la fenêtre (sauf si une vidéo ou le choix d'un clip est ouvert)
  if (st.ui && S.ui && st.ui !== S.ui && $('#player').hidden && $('#picker').hidden && $('#sfxpk').hidden && $('#gifpk').hidden && !(typeof CL !== 'undefined' && CL.busy)) { location.reload(); return; }
  S.ui = S.ui || st.ui;
  S.cat_.proxy = st.proxy; proxyStatus(st.proxy);
  if (st.sig && S.cat_.sig && st.sig !== S.cat_.sig) {
    const before = new Map([...S.cat_.motions, ...S.cat_.clips].map(i => [i.id, i.versions.map(v => v.id)]));
    S.cat_ = await api('/api/catalog');
    const news = [];
    for (const it of [...S.cat_.motions, ...S.cat_.clips]) {
      const old = before.get(it.id);
      const added = it.versions.filter(v => !old || !old.includes(v.id));
      if (added.length) news.push(`${it.title} (${added.map(v => v.label).join(', ')})`);
    }
    counts(); renderCats();
    if (S.item) { // lecteur ouvert : on met à jour les boutons de version sans couper la lecture
      const it = findItem(S.item.id);
      if (it) { S.item = it; $('#p-versions').innerHTML = it.versions.length > 1 ? it.versions.map(v => `<button data-v="${v.id}" class="${v.id === S.ver.id ? 'on' : ''}">${esc(v.label)}${v.id === it.defaultVersion ? ' ★' : ''}</button>`).join('') : ''; }
    } else render();
    if (news.length) toast('✨ Nouveau dans la médiathèque : ' + esc(news.slice(0, 2).join(' · ')) + (news.length > 2 ? ` (+${news.length - 2})` : ''), 7000);
  }
}, 8000);
setInterval(() => fetch('/api/ping').catch(() => {}), 60e3);
// suivi des demandes traitées par Claude (rafraîchi toutes les 20 s)
setInterval(async () => {
  const l = await api('/api/requests').catch(() => null); if (!l) return;
  const sig = x => x.map(r => r.id + r.status + (r.reponse || '')).join('|');
  if (sig(l) === sig(S.reqs)) return;
  const newlyDone = l.filter(r => r.status === 'faite' && S.reqs.find(o => o.id === r.id && o.status !== 'faite'));
  S.reqs = l; counts();
  if (S.view === 'requests' && $('#player').hidden) render();
  if (S.item) { drawMarks(); miniReqs(); }
  if (newlyDone.length) { toast(`✓ Claude a terminé : ${esc(newlyDone[0].title)}${newlyDone.length > 1 ? ` (+${newlyDone.length - 1})` : ''} — la nouvelle version apparaît toute seule`, 8000); }
}, 20e3);

// ------------------------------------------------------------------ navigation
function goView(view) {
  document.querySelectorAll('.nav button').forEach(x => x.classList.toggle('on', x.dataset.view === view));
  $('#b-montage').classList.toggle('on', view === 'montage');
  S.view = view; S.cat = null; S.dir = null; closeCtx(); $('#grid').scrollTop = 0; renderCats(); render();
}
document.querySelector('.nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) goView(b.dataset.view); });
$('#b-montage').onclick = () => goView('montage');
$('#cats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || dirBtn(b)) return; S.cat = b.dataset.cat || null; S.dir = null; renderCats(); render(); $('#grid').scrollTop = 0; });
$('#q').addEventListener('input', e => { S.q = e.target.value; render(); });
$('#sort').addEventListener('change', e => { S.sort = e.target.value; render(); });
$('#rescan').addEventListener('click', async () => { toast('Recherche des nouvelles vidéos…'); await load(true); toast('Médiathèque à jour ✓'); });
$('#grid').addEventListener('click', async e => {
  const c = e.target.closest('.card'); if (c) return openItem(findItem(c.dataset.id));
  if (e.target.closest('#copy-all')) {
    const txt = S.reqs.filter(r => r.status !== 'faite').map((r, i) => `### Demande ${i + 1}\n${r.prompt}`).join('\n\n');
    await navigator.clipboard.writeText(txt); return toast('Toutes les demandes à faire sont copiées — colle-les dans Claude');
  }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const r = S.reqs.find(x => x.id === a.closest('[data-rid]').dataset.rid);
  if (a.dataset.act === 'copy') { await navigator.clipboard.writeText(r.prompt); toast('Copié — colle-le dans Claude (Ctrl+V)'); }
  if (a.dataset.act === 'toggle') { await api('/api/requests/' + r.id, { method: 'PATCH', body: { status: r.status === 'faite' ? 'à faire' : 'faite' } }); S.reqs = await api('/api/requests'); counts(); render(); }
  if (a.dataset.act === 'del') { if (!confirm('Supprimer cette demande ?')) return; await api('/api/requests/' + r.id, { method: 'DELETE' }); S.reqs = await api('/api/requests'); counts(); render(); }
  if (a.dataset.act === 'goto') gotoReq(r);
  if (a.dataset.act === 'reuse') { M.title = r.title || ''; M.rushes = (r.rushes || []).filter(x => findFile(x.fileId)).map(x => ({ ...x, consigne: x.consigne || x.note || '' })); M.consignes = r.consignes || ''; M.audio = r.audio ? { id: r.audio.id, name: r.audio.name, dur: r.audio.dur } : null; saveM(); $('#grid').innerHTML = ''; goView('montage'); if (M.rushes.length < (r.rushes || []).length) toast('Certains rushes ne sont plus dans la médiathèque'); }
  if (a.dataset.act === 'out') api('/api/reveal', { method: 'POST', body: { path: r.sortie } });
  if (a.dataset.act === 'claude') return launchClaude(r, a);
  if (a.dataset.act === 'clog') return showClaudeLog(r);
});
const findItem = id => [...S.cat_.motions, ...S.cat_.clips].find(i => i.id === id);
const findFile = fid => [...S.cat_.motions, ...S.cat_.clips].some(i => i.versions.some(v => v.id === fid));
function gotoReq(r) {
  const it = findItem(r.itemId); if (!it) return toast('Cette vidéo n\'est plus dans la médiathèque');
  openItem(it, r.fileId, () => { setSel(r.t0, r.t1 > r.t0 ? r.t1 : null); V.currentTime = r.t0; });
}

// ------------------------------------------------------------------ lecteur
const V = $('#video');
V.crossOrigin = 'anonymous';
// la vidéo passe par 127.0.0.1 (et non localhost) : le navigateur ouvre alors des connexions à part,
// la lecture ne fait jamais la queue derrière les vignettes
const MEDIA = location.hostname === 'localhost' ? `http://127.0.0.1:${location.port}` : '';
const P = { t0: null, t1: null, pins: [], marks: [], pinning: false, loop: false, types: new Set(), inserts: [], sfx: [], gifs: [] };
function openItem(it, verId, after) {
  const dr = draftGet(it.id);
  S.item = it; S.ver = it.versions.find(v => v.id === verId) || (dr && it.versions.find(v => v.id === dr.ver)) || ver(it);
  $('#player').hidden = false;
  $('#grid').innerHTML = ''; // stoppe le chargement des vignettes derrière le lecteur
  $('#p-cat').textContent = it.category + (it.tag ? ' · ' + it.tag : '');
  $('#p-name').textContent = it.title;
  $('#p-versions').innerHTML = it.versions.length > 1 ? it.versions.map(v => `<button data-v="${v.id}" class="${v.id === S.ver.id ? 'on' : ''}">${esc(v.label)}${v.id === it.defaultVersion ? ' ★' : ''}</button>`).join('') : '';
  const isM = it.kind === 'motion';
  $('#ask-title').textContent = isM ? 'Demander un changement' : 'Noter un passage pour Claude';
  $('#text-label').textContent = isM ? 'Ce que tu veux changer' : 'Ta note';
  $('#text').placeholder = isM ? 'Ex. : le mot « jambes » arrive trop tôt, cale-le sur la voix. Monte un peu le texte.' : 'Ex. : garde ce passage pour le prochain reel sur les pieds, en ralenti.';
  $('#types').innerHTML = (isM ? TYPES_MOTION : TYPES_CLIP).map(t => `<button type="button">${esc(t)}</button>`).join('');
  $('#sfx-field').style.display = isM ? '' : 'none';
  $('#gif-field').style.display = isM ? '' : 'none';
  resetAsk(); setAskMode(it.montage ? 'rush' : 'all'); $('#ask-mode').hidden = !it.montage;
  draftRestore(dr);
  loadVersion(after);
}
// ------------------------------------------------------------------ retouche rush par rush (vidéos sorties de « Monter une vidéo »)
const RE = { mode: 'all', ch: {}, repl: {} };
const rushSegs = n => ((S.item?.montage?.plans || {})[S.ver?.id] || []).filter(x => x.rush === n).map(x => [x.start, x.end]);
function setAskMode(m) {
  RE.mode = m;
  document.querySelectorAll('#ask-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#ask').classList.toggle('rushmode', m === 'rush');
  $('#rush-edit').hidden = m !== 'rush';
  $('#text-label').textContent = m === 'rush' ? 'Sur toute la vidéo (optionnel)' : (S.item?.kind === 'motion' ? 'Ce que tu veux changer' : 'Ta note');
  if (m === 'rush') renderRushEdit();
}
$('#ask-mode').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) setAskMode(b.dataset.m); });
function renderRushEdit() {
  const mt = S.item?.montage; if (!mt) return;
  const known = Object.keys(mt.plans || {}).includes(S.ver?.id);
  $('#rush-edit').innerHTML = `<p class="hint">Écris sous chaque rush ce que tu veux changer sur ce plan. Clique sur ⏱ pour aller voir le plan dans la vidéo.${known ? '' : ' (Les temps exacts des plans ne sont pas encore connus pour cette version : Claude les retrouvera.)'}</p>` +
    mt.rushes.map(x => { const segs = rushSegs(x.n), rp = RE.repl[x.n];
      return `<div class="rr" data-n="${x.n}"><div class="rr-h"><img src="/thumb/${x.fileId}.jpg" alt=""><div><b>Rush ${x.n}</b><span>${esc(x.title)}</span>
        ${segs.map((g, k) => `<button type="button" class="mini tsg" data-seek="${x.n}:${k}">⏱ ${tc(g[0])} → ${tc(g[1])}</button>`).join('')}</div></div>
        ${x.script ? `<div class="rr-s">« ${esc(x.script)} »</div>` : ''}
        <textarea data-rr="${x.n}" rows="2" placeholder="Ex. : coupe plus tôt, zoom sur les mains, texte trop bas…">${esc(RE.ch[x.n] || '')}</textarea>
        ${rp ? `<div class="ins-item"><img src="/thumb/${rp.fileId}.jpg" alt=""><div><b>Remplacé par : ${esc(rp.title)}</b><span>${rp.t1 > rp.t0 ? `${tc(rp.t0)} → ${tc(rp.t1)}` : 'tout le clip'}</span></div><button type="button" data-unrepl="${x.n}" title="Ne plus remplacer">✕</button></div>`
          : `<button type="button" class="mini rr-rep" data-repl="${x.n}">Remplacer ce rush…</button>`}</div>`; }).join('');
}
$('#rush-edit').addEventListener('input', e => { const t = e.target.closest('textarea[data-rr]'); if (t) RE.ch[t.dataset.rr] = t.value; });
$('#rush-edit').addEventListener('click', e => {
  const sk = e.target.closest('[data-seek]');
  if (sk) { const [n, k] = sk.dataset.seek.split(':').map(Number); const g = rushSegs(n)[k]; if (g) { V.pause(); setSel(g[0], g[1]); V.currentTime = g[0]; } return; }
  const rp = e.target.closest('[data-repl]'); if (rp) { V.pause(); setPinning(false); return openPicker('retouche', +rp.dataset.repl); }
  const un = e.target.closest('[data-unrepl]'); if (un) { delete RE.repl[un.dataset.unrepl]; renderRushEdit(); }
});
// surligne le rush en train de passer dans la vidéo
V.addEventListener('timeupdate', () => {
  if (RE.mode !== 'rush' || !S.item?.montage) return;
  const t = V.currentTime, pl = (S.item.montage.plans || {})[S.ver?.id] || [];
  const cur = pl.find(x => t >= x.start && t < x.end)?.rush;
  document.querySelectorAll('#rush-edit .rr').forEach(el => el.classList.toggle('cur', +el.dataset.n === cur));
});
function loadVersion(after) {
  const v = S.ver;
  $('#p-path').textContent = v.path;
  $('#p-meta').textContent = `${v.w}×${v.h} · ${dur(v.dur)} · ${(v.size / 1e6).toFixed(0)} Mo · ${day(v.mtime)}` + (v.copies?.length ? ` · aussi copié dans ${v.copies.length} autre(s) dossier(s)` : '');
  $('#v-loading').classList.add('on');
  V.src = MEDIA + '/media/' + v.id + '?t=' + (v.proxy ? 1 : 0);
  V.playbackRate = Number(document.querySelector('.seg .on').dataset.rate);
  $('#strip').innerHTML = '';
  V.onerror = () => { $('#v-loading').classList.add('on'); $('#v-loading').textContent = 'Cette vidéo 4K est encore en préparation — réessaie dans une minute (barre en bas à gauche).'; };
  $('#v-loading').textContent = 'Chargement…';
  V.onloadeddata = () => {
    $('#v-loading').classList.remove('on');
    if (after) { after(); after = null; } else if (V.currentTime > 0.01) V.currentTime = 0;
    if (!$('#strip').children.length) $('#strip').innerHTML = Array.from({ length: 14 }, (_, i) => `<img src="/frame/${v.id}/${i}.jpg" alt="">`).join('');
  };
  $('#t-dur').textContent = tc(v.dur);
  drawMarks(); miniReqs(); renderTMarks(); if (P.t0 != null) setSel(P.t0, P.t1); if (RE.mode === 'rush') renderRushEdit();
}
function closePlayer() { draftSave(); V.pause(); V.removeAttribute('src'); V.load(); $('#player').hidden = true; setPinning(false); S.item = null; render(); }
$('#p-close').onclick = closePlayer;
$('#p-versions').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.ver = S.item.versions.find(v => v.id === b.dataset.v); document.querySelectorAll('#p-versions button').forEach(x => x.classList.toggle('on', x === b)); loadVersion(); });

// lecture
const playIco = () => $('#i-play').innerHTML = V.paused ? '<path d="M7 4l13 8-13 8z"/>' : '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
V.addEventListener('play', playIco); V.addEventListener('pause', playIco);
const toggle = () => { if (P.pinning) return; V.paused ? V.play() : V.pause(); };
$('#b-play').onclick = toggle; V.addEventListener('click', e => { if (!P.pinning) toggle(); });
const step = d => { V.pause(); V.currentTime = Math.max(0, Math.min(V.duration || 0, V.currentTime + d)); };
$('#b-back').onclick = () => step(-1 / 30); $('#b-fwd').onclick = () => step(1 / 30);
document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); V.playbackRate = Number(b.dataset.rate); });
$('#b-loop').onclick = () => { P.loop = !P.loop; $('#b-loop').classList.toggle('on', P.loop); };
$('#b-mute').onclick = () => { V.muted = !V.muted; $('#i-vol').innerHTML = V.muted ? '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6"/>'; };
function tick() {
  if (S.item && V.duration) {
    if (P.loop && P.t1 != null && !V.paused && (V.currentTime >= P.t1 || V.currentTime < P.t0 - 0.05)) V.currentTime = P.t0;
    $('#t-cur').textContent = tc(V.currentTime);
    $('#playhead').style.left = (100 * V.currentTime / V.duration) + '%';
    document.querySelectorAll('#pins i').forEach(el => el.classList.toggle('far', Math.abs(Number(el.dataset.t) - V.currentTime) > 0.75));
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// timeline : clic = se placer, glisser = sélectionner
const TL = $('#timeline');
const tAt = x => { const r = TL.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * (V.duration || S.ver?.dur || 0); };
let drag = null;
TL.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  e.preventDefault(); tmClose();
  const h = e.target.closest('.h');
  if (h) drag = { mode: h.classList.contains('h0') ? 'h0' : 'h1' };
  else drag = { mode: 'new', x0: e.clientX, t0: tAt(e.clientX), moved: false };
});
window.addEventListener('mousemove', e => {
  if (TL.matches(':hover')) { const ht = $('#hover-t'); const r = TL.getBoundingClientRect(); ht.style.left = (e.clientX - r.left) + 'px'; ht.textContent = tc(tAt(e.clientX)); }
  if (!drag) return;
  const t = tAt(e.clientX);
  if (drag.mode === 'h0') { setSel(Math.min(t, P.t1 - 0.1), P.t1); V.currentTime = P.t0; }
  else if (drag.mode === 'h1') { setSel(P.t0, Math.max(t, P.t0 + 0.1)); V.currentTime = P.t1; }
  else if (Math.abs(e.clientX - drag.x0) > 4 || drag.moved) { drag.moved = true; setSel(Math.min(drag.t0, t), Math.max(drag.t0, t)); V.currentTime = t; }
});
window.addEventListener('mouseup', e => {
  if (!drag) return;
  if (drag.mode === 'new' && !drag.moved) V.currentTime = drag.t0;
  if (drag.mode === 'new' && drag.moved) { V.pause(); V.currentTime = P.t0; }
  drag = null;
});
function setSel(a, b) {
  P.t0 = a; P.t1 = b;
  const sel = $('#sel'), d = V.duration || S.ver?.dur || 1;
  if (a == null) { sel.classList.remove('on'); $('#range-val').textContent = 'Toute la vidéo'; return; }
  if (b == null) { sel.classList.remove('on'); $('#range-val').textContent = `À partir de ${tc(a)}`; return; }
  sel.classList.add('on'); sel.style.left = (100 * a / d) + '%'; sel.style.width = (100 * (b - a) / d) + '%';
  $('#sel-label').textContent = `${(b - a).toFixed(1).replace('.', ',')} s`;
  $('#range-val').textContent = `${tc(a)} → ${tc(b)}`;
}
const setIn = () => { const t = V.currentTime; setSel(t, P.t1 != null && P.t1 > t ? P.t1 : null); if (P.t1 == null) $('#range-val').textContent = `Début ${tc(t)} · place la fin (O)`; };
const setOut = () => { const t = V.currentTime; const a = P.t0 != null && P.t0 < t ? P.t0 : 0; setSel(a, t); };
$('#b-in').onclick = setIn; $('#b-out').onclick = setOut; $('#b-clear').onclick = () => setSel(null, null);

// repères
function setPinning(on) { P.pinning = on; $('#vwrap').classList.toggle('pinning', on); $('#b-pin').classList.toggle('on', on); if (on) V.pause(); }
$('#b-pin').onclick = () => setPinning(!P.pinning);
$('#vwrap').addEventListener('click', e => {
  if (!P.pinning) return;
  const r = V.getBoundingClientRect();
  P.pins.push({ x: 100 * (e.clientX - r.left) / r.width, y: 100 * (e.clientY - r.top) / r.height, t: V.currentTime, note: '' });
  if (P.t0 == null) setSel(V.currentTime, null);
  setPinning(false); renderPins();
  setTimeout(() => document.querySelector(`#pin-list li:last-child input`)?.focus(), 30);
});
function renderPins() {
  $('#pins').innerHTML = P.pins.map((p, i) => `<i data-t="${p.t}" style="left:${p.x}%;top:${p.y}%">${i + 1}</i>`).join('');
  $('#pin-list').innerHTML = P.pins.map((p, i) => `<li><b>${i + 1}</b><em data-i="${i}" title="Aller à ce moment">${tc(p.t)}</em><input data-i="${i}" placeholder="C'est quoi ? (ex. le logo, ce mot…)" value="${esc(p.note)}"><button type="button" data-del="${i}" title="Retirer">✕</button></li>`).join('');
}
$('#pin-list').addEventListener('input', e => { if (e.target.dataset.i != null) P.pins[e.target.dataset.i].note = e.target.value; });
$('#pin-list').addEventListener('click', e => {
  if (e.target.dataset.del != null) { P.pins.splice(+e.target.dataset.del, 1); renderPins(); }
  if (e.target.tagName === 'EM') { V.pause(); V.currentTime = P.pins[+e.target.dataset.i].t; }
});
$('#types').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.classList.toggle('on'); b.classList.contains('on') ? P.types.add(b.textContent) : P.types.delete(b.textContent); });

function resetAsk() { TM.start = null; P.marks = []; renderTMarks(); RE.ch = {}; RE.repl = {}; P.sfx = []; renderSfx(); P.gifs = []; renderGifs(); P.inserts = []; renderInserts(); P.pins = []; P.types.clear(); document.querySelectorAll('#types .on').forEach(b => b.classList.remove('on')); $('#text').value = ''; renderPins(); setSel(null, null); setPinning(false); }

// capture annotée (image au début du passage ou au moment courant, avec repères)
async function snapshot() {
  const t = P.pins[0]?.t ?? (P.t0 ?? V.currentTime);
  if (Math.abs(V.currentTime - t) > 0.04) { V.currentTime = t; await new Promise(r => V.addEventListener('seeked', r, { once: true })); }
  const w = V.videoWidth, h = V.videoHeight; if (!w) return null;
  const sc = Math.min(1, 900 / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
  const g = c.getContext('2d'); g.drawImage(V, 0, 0, c.width, c.height);
  const R = Math.max(14, c.width * 0.028);
  P.pins.forEach((p, i) => {
    const x = p.x / 100 * c.width, y = p.y / 100 * c.height;
    g.beginPath(); g.arc(x, y, R * 1.6, 0, 7); g.fillStyle = 'rgba(255,181,71,.28)'; g.fill();
    g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = '#ffb547'; g.fill();
    g.fillStyle = '#241600'; g.font = `800 ${R * 1.05}px Montserrat, Segoe UI, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, y + 1);
  });
  const label = P.t1 != null ? `${tc(P.t0)} → ${tc(P.t1)}` : tc(t);
  g.font = `700 ${Math.max(14, c.width * 0.032)}px Montserrat, Segoe UI, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top';
  const tw = g.measureText(label).width, pad = c.width * 0.02;
  g.fillStyle = 'rgba(6,12,24,.82)'; g.fillRect(pad, pad, tw + pad * 2, Math.max(14, c.width * 0.032) + pad * 1.4);
  g.fillStyle = '#2ad4c0'; g.fillText(label, pad * 2, pad * 1.7);
  return c.toDataURL('image/png');
}
$('#ask').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('#text').value.trim();
  const mt = S.item.montage; // rush par rush : envoyé même si on est sur l'onglet « Toute la vidéo »
  const go = (e.submitter || $('#b-send')).dataset.go === '1';
  const rushChanges = mt ? mt.rushes.filter(x => (RE.ch[x.n] || '').trim() || RE.repl[x.n]).map(x => ({ n: x.n, title: x.title, path: x.path, fileId: x.fileId, script: x.script, segs: rushSegs(x.n), change: (RE.ch[x.n] || '').trim(), replace: RE.repl[x.n] || null })) : [];
  if (!text && !rushChanges.length && !P.pins.some(p => p.note) && !P.marks.length && !P.inserts.length && !P.sfx.length && !P.gifs.length) { (mt ? document.querySelector('#rush-edit textarea') : $('#text')).focus(); return toast(mt ? 'Écris ce que tu veux changer sous au moins un rush 🙂' : 'Écris ce que tu veux changer 🙂'); }
  const btn = $('#b-send'), btn2 = $('#b-send2'); btn.disabled = btn2.disabled = true;
  try {
    const png = await snapshot();
    const it = S.item;
    const d = await api('/api/requests', { method: 'POST', body: {
      kind: it.kind, itemId: it.id, fileId: S.ver.id, title: it.title, versionLabel: S.ver.label,
      project: it.kind === 'motion' ? it.dir : null,
      t0: P.t0 ?? 0, t1: P.t1 ?? 0, pins: P.pins, inserts: P.inserts,
      marks: P.marks.map(m => ({ t: m.t, t1: m.t1, note: m.note, rush: mt ? rushAt(m.t) : null })), types: [...P.types], text, png, rushChanges, montageReq: mt ? mt.reqId : null,
      sfx: P.sfx.map(x => ({ id: x.id, t: x.t, vol: x.vol, note: x.note, rush: mt ? rushAt(x.t) : null })),
      gifs: P.gifs.map(x => ({ id: x.id, t: x.t, dur: x.dur, pos: x.pos, size: x.size, note: x.note, rush: mt ? rushAt(x.t) : null })) } });
    if (d.error) throw new Error(d.error);
    let copied = true; try { await navigator.clipboard.writeText(d.prompt); } catch { copied = false; }
    localStorage.removeItem('brouillon:' + it.id);
    resetAsk(); if (RE.mode === 'rush') setAskMode('rush'); draftSave();
    if (go) {
      const c = await api(`/api/requests/${d.id}/claude`, { method: 'POST' });
      if (c.error === 'login') toast('✓ Demande enregistrée. Pour que Claude la lance, connecte d\'abord Claude : onglet Demandes → « ▶ Lancer Claude ».', 8000);
      else if (c.error) toast('✓ Demande enregistrée, mais Claude n\'a pas pu démarrer : ' + esc(c.error) + ' — relance-le depuis l\'onglet Demandes.', 8000);
      else toast('▶ Demande envoyée : Claude s\'est mis au travail dessus. Le résultat arrivera tout seul (onglet Demandes).', 7000);
      await claudeState(true);
    } else toast('✓ Demande enregistrée. Lance-la quand tu veux avec « ▶ Lancer Claude » dans l\'onglet Demandes.', 6000);
    S.reqs = await api('/api/requests'); counts(); drawMarks(); miniReqs();
  } catch (err) { toast('Oups : ' + esc(err.message)); }
  btn.disabled = btn2.disabled = false;
});
function itemReqs() { return S.item ? S.reqs.filter(r => r.itemId === S.item.id) : []; }
function drawMarks() {
  const d = S.ver?.dur || 1;
  $('#marks').innerHTML = itemReqs().filter(r => r.fileId === S.ver.id && r.status !== 'faite').map(r => r.t1 > r.t0
    ? `<i style="left:${100 * r.t0 / d}%;width:${100 * (r.t1 - r.t0) / d}%"></i>` : `<b style="left:${100 * r.t0 / d}%"></b>`).join('');
}
function miniReqs() {
  const l = itemReqs();
  $('#p-reqs').innerHTML = l.length ? l.map(r => `<div class="mini-req" data-rid="${r.id}"><span class="tcs">${r.t1 > r.t0 ? `${tc(r.t0)} → ${tc(r.t1)}` : tc(r.t0)} · ${esc(r.versionLabel || '')} ${r.status === 'faite' ? '· ✓ faite' : ''}</span><p>${esc(r.text)}</p></div>`).join('') : '<span class="muted">Aucune pour l\'instant.</span>';
}
$('#p-reqs').addEventListener('click', e => { const m = e.target.closest('.mini-req'); if (!m) return; const r = S.reqs.find(x => x.id === m.dataset.rid); if (r.fileId !== S.ver.id) { S.ver = S.item.versions.find(v => v.id === r.fileId) || S.ver; loadVersion(() => { setSel(r.t0, r.t1 > r.t0 ? r.t1 : null); V.currentTime = r.t0; }); } else { setSel(r.t0, r.t1 > r.t0 ? r.t1 : null); V.currentTime = r.t0; } });
$('#b-reveal').onclick = () => api('/api/reveal', { method: 'POST', body: { fileId: S.ver.id } });
$('#b-save').onclick = async () => {
  const it = S.item, v = S.ver, b = $('#b-save');
  const ext = (v.path.match(/\.\w+$/) || ['.mp4'])[0];
  const name = it.kind === 'motion' ? `${it.title}${it.versions.length > 1 ? ' - ' + v.label : ''}${ext}` : v.path.split(/[\\/]/).pop();
  b.disabled = true; toast('Choisis où enregistrer la vidéo…', 2500);
  try {
    const r = await api('/api/save', { method: 'POST', body: { fileId: v.id, name } });
    if (r.ok) toast('✓ Vidéo enregistrée : ' + esc(r.path), 6000); else if (r.error) toast('Oups : ' + esc(r.error));
  } catch (e) { toast('Oups : ' + esc(e.message)); }
  b.disabled = false;
};
$('#b-open').onclick = () => api('/api/open', { method: 'POST', body: { fileId: S.ver.id } });

// clavier
document.addEventListener('keydown', e => {
  if (!$('#gifpk').hidden) {
    if (e.key === 'Escape') { if (/INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.value) return document.activeElement.blur(); closeGifPick(); }
    return;
  }
  if (!$('#sfxpk').hidden) {
    if (e.key === 'Escape') { if (/INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.value) return document.activeElement.blur(); closeSfxPick(); }
    return;
  }
  if (!$('#picker').hidden) {
    const typing2 = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (e.key === 'Escape') { if (typing2) return document.activeElement.blur(); return closePicker(); }
    if (typing2 || !K.item) return;
    const k2 = e.key.toLowerCase();
    if (k2 === ' ') { e.preventDefault(); V2.paused ? V2.play() : V2.pause(); }
    else if (k2 === 'arrowleft') { e.preventDefault(); V2.pause(); V2.currentTime -= e.shiftKey ? 1 : 1 / 30; }
    else if (k2 === 'arrowright') { e.preventDefault(); V2.pause(); V2.currentTime += e.shiftKey ? 1 : 1 / 30; }
    else if (k2 === 'i') $('#pk-in').click(); else if (k2 === 'o') $('#pk-out').click();
    return;
  }
  if ($('#player').hidden) { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && S.view !== 'montage' && S.view !== 'requests') { e.preventDefault(); $('#q').focus(); } return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (TM.start && e.key === 'Escape') { e.preventDefault(); TM.start = null; return renderTMarks(); }
  if (TM.pop) { if (e.key === 'Escape') { e.preventDefault(); tmClose(); } return; }
  if (!typing && e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return tmAddPoint(V.currentTime, true); }
  if (e.key === 'Escape') { if (typing) return document.activeElement.blur(); if (P.pinning) return setPinning(false); return closePlayer(); }
  if (typing) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); toggle(); }
  else if (k === 'arrowleft') { e.preventDefault(); step(e.shiftKey ? -1 : -1 / 30); }
  else if (k === 'arrowright') { e.preventDefault(); step(e.shiftKey ? 1 : 1 / 30); }
  else if (k === 'i') setIn(); else if (k === 'o') setOut();
  else if (k === 'l') $('#b-loop').click(); else if (k === 'm') $('#b-mute').click();
  else if (k === 'p') setPinning(!P.pinning);
});

// ------------------------------------------------------------------ vidéo à intégrer (sélecteur)
const V2 = $('#video2'); V2.crossOrigin = 'anonymous';
const K = { kind: 'clips', q: '', item: null, ver: null, t0: null, t1: null, target: 'ask', slot: null };
function openPicker(target, slot = null) {
  K.target = target; K.slot = slot;
  const mt = target === 'montage';
  const rt = target === 'retouche';
  $('#pk-head-title').textContent = rt ? `Remplacer le rush ${slot}` : mt ? (slot != null && M.rushes[slot] ? `Remplacer le rush ${slot + 1}` : 'Choisir un rush pour le montage') : 'Choisir la vidéo à intégrer';
  $('#pk-add span').textContent = rt ? 'Remplacer par ce passage' : mt ? (slot != null && M.rushes[slot] ? 'Remplacer par ce passage' : 'Ajouter ce passage au montage') : 'Ajouter ce passage à la demande';
  $('#pk-note').hidden = mt || rt;
  $('#picker').hidden = false; renderPicker(); setTimeout(() => $('#pk-q').focus(), 30);
}
function renderInserts() {
  $('#ins-list').innerHTML = P.inserts.map((x, i) => `<div class="ins-item"><img src="/thumb/${x.fileId}.jpg" alt="">
    <div><b>${esc(x.title)}</b><span>${x.t1 > x.t0 ? `${tc(x.t0)} → ${tc(x.t1)} (${(x.t1 - x.t0).toFixed(1).replace('.', ',')} s)` : 'Tout le clip'}</span>${x.note ? `<em>${esc(x.note)}</em>` : ''}</div>
    <button type="button" data-i="${i}" title="Retirer">✕</button></div>`).join('');
  $('#b-ins span').textContent = P.inserts.length ? 'Ajouter une autre vidéo' : 'Choisir une autre vidéo à intégrer';
}
$('#ins-list').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; P.inserts.splice(+b.dataset.i, 1); renderInserts(); });
$('#b-ins').onclick = () => { V.pause(); setPinning(false); openPicker('ask'); };
function closePicker() { V2.pause(); V2.removeAttribute('src'); V2.load(); $('#picker').hidden = true; K.item = null; $('#pk-player').hidden = true; $('#pk-empty').hidden = false; }
$('#pk-close').onclick = closePicker;
$('#picker').addEventListener('mousedown', e => { if (e.target.id === 'picker') closePicker(); });
$('#pk-kind').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; K.kind = b.dataset.k; document.querySelectorAll('#pk-kind button').forEach(x => x.classList.toggle('on', x === b)); renderPicker(); });
$('#pk-q').addEventListener('input', e => { K.q = e.target.value; renderPicker(); });
function renderPicker() {
  const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = norm(K.q);
  const all = K.kind === 'clips' ? S.cat_.clips : S.cat_.motions;
  const cs = K.kind === 'clips' ? S.cat_.clipCats : S.cat_.motionCats;
  const list = all.filter(i => i.id !== S.item?.id && (!q || norm(i.title + ' ' + i.category + ' ' + (i.tag || '') + ' ' + i.name).includes(q)));
  $('#pk-list').innerHTML = cs.filter(c => list.some(i => i.category === c)).map(c => `<h4>${esc(c)}</h4><div class="pk-grid">` +
    list.filter(i => i.category === c).sort((a, b) => b.date - a.date).map(i => { const v = ver(i); return `<button type="button" class="pk-card ${K.item?.id === i.id ? 'on' : ''}" data-id="${i.id}">
      <img loading="lazy" src="/thumb/${v.id}.jpg" alt=""><div>${esc(i.title)}<small>${dur(v.dur)}${i.tag ? ' · ' + esc(i.tag) : ''}</small></div></button>`; }).join('') + '</div>').join('')
    || '<div class="empty">Rien ne correspond.</div>';
}
$('#pk-list').addEventListener('click', e => {
  const c = e.target.closest('.pk-card'); if (!c) return;
  document.querySelectorAll('.pk-card.on').forEach(x => x.classList.remove('on')); c.classList.add('on');
  K.item = findItem(c.dataset.id); K.ver = ver(K.item);
  $('#pk-empty').hidden = true; $('#pk-player').hidden = false;
  $('#pk-title').textContent = K.item.title + (K.item.versions.length > 1 ? ` (${K.ver.label})` : '');
  $('#pk-dur').textContent = tc(K.ver.dur); $('#pk-note').value = '';
  pkSel(null, null);
  V2.src = MEDIA + '/media/' + K.ver.id;
  $('#pk-strip').innerHTML = '';
  V2.onloadeddata = () => { if (!$('#pk-strip').children.length) $('#pk-strip').innerHTML = Array.from({ length: 14 }, (_, i) => `<img src="/frame/${K.ver.id}/${i}.jpg" alt="">`).join(''); };
});
const pkIco = () => $('#pk-iplay').innerHTML = V2.paused ? '<path d="M7 4l13 8-13 8z"/>' : '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
V2.addEventListener('play', pkIco); V2.addEventListener('pause', pkIco);
$('#pk-play').onclick = () => V2.paused ? V2.play() : V2.pause();
V2.addEventListener('click', () => V2.paused ? V2.play() : V2.pause());
$('#pk-back').onclick = () => { V2.pause(); V2.currentTime -= 1 / 30; };
$('#pk-fwd').onclick = () => { V2.pause(); V2.currentTime += 1 / 30; };
function pkSel(a, b) {
  K.t0 = a; K.t1 = b; const sel = $('#pk-sel'), d = V2.duration || K.ver?.dur || 1;
  if (a == null || b == null) { sel.classList.remove('on'); $('#pk-range').textContent = a == null ? 'Tout le clip' : `Début ${tc(a)} · place la fin`; return; }
  sel.classList.add('on'); sel.style.left = (100 * a / d) + '%'; sel.style.width = (100 * (b - a) / d) + '%';
  $('#pk-sel-label').textContent = `${(b - a).toFixed(1).replace('.', ',')} s`;
  $('#pk-range').textContent = `${tc(a)} → ${tc(b)}`;
}
(function pkTick() {
  if (K.item && V2.duration) {
    if (K.t1 != null && !V2.paused && V2.currentTime >= K.t1) V2.currentTime = K.t0; // boucle sur le passage choisi
    $('#pk-cur').textContent = tc(V2.currentTime); $('#pk-head').style.left = (100 * V2.currentTime / V2.duration) + '%';
  }
  requestAnimationFrame(pkTick);
})();
const PTL = $('#pk-tl');
const pkAt = x => { const r = PTL.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * (V2.duration || K.ver?.dur || 0); };
let pkDrag = null;
PTL.addEventListener('mousedown', e => {
  e.preventDefault(); const h = e.target.closest('.h');
  pkDrag = h ? { mode: h.classList.contains('h0') ? 'h0' : 'h1' } : { mode: 'new', x0: e.clientX, t0: pkAt(e.clientX), moved: false };
});
window.addEventListener('mousemove', e => {
  if (!pkDrag) return; const t = pkAt(e.clientX);
  if (pkDrag.mode === 'h0') { pkSel(Math.min(t, K.t1 - 0.1), K.t1); V2.currentTime = K.t0; }
  else if (pkDrag.mode === 'h1') { pkSel(K.t0, Math.max(t, K.t0 + 0.1)); V2.currentTime = K.t1; }
  else if (Math.abs(e.clientX - pkDrag.x0) > 4 || pkDrag.moved) { pkDrag.moved = true; pkSel(Math.min(pkDrag.t0, t), Math.max(pkDrag.t0, t)); V2.currentTime = t; }
});
window.addEventListener('mouseup', () => {
  if (!pkDrag) return;
  if (pkDrag.mode === 'new' && !pkDrag.moved) V2.currentTime = pkDrag.t0;
  if (pkDrag.mode === 'new' && pkDrag.moved) { V2.pause(); V2.currentTime = K.t0; }
  pkDrag = null;
});
$('#pk-in').onclick = () => { const t = V2.currentTime; pkSel(t, K.t1 != null && K.t1 > t ? K.t1 : null); };
$('#pk-out').onclick = () => { const t = V2.currentTime; pkSel(K.t0 != null && K.t0 < t ? K.t0 : 0, t); };
$('#pk-clear').onclick = () => pkSel(null, null);
$('#pk-add').onclick = () => {
  if (!K.item) return;
  const whole = K.t0 == null || K.t1 == null;
  if (K.target === 'retouche') {
    RE.repl[K.slot] = { fileId: K.ver.id, title: K.item.title + (K.item.versions.length > 1 ? ` (${K.ver.label})` : ''), t0: whole ? 0 : K.t0, t1: whole ? 0 : K.t1 };
    closePicker(); renderRushEdit(); return toast(`✓ Rush ${K.slot} sera remplacé — tu peux préciser comment dessous`);
  }
  if (K.target === 'montage') {
    const x = { itemId: K.item.id, fileId: K.ver.id, title: K.item.title + (K.item.versions.length > 1 ? ` (${K.ver.label})` : ''), category: K.item.category, path: K.ver.path,
      dur: K.ver.dur, t0: whole ? 0 : K.t0, t1: whole ? 0 : K.t1, script: '', consigne: '' };
    const replace = K.slot != null && M.rushes[K.slot];
    if (replace) { x.script = replace.script || ''; x.consigne = replace.consigne || ''; M.rushes[K.slot] = x; } else if (K.slot != null && K.slot < M.rushes.length) M.rushes.splice(K.slot, 0, x); else M.rushes.push(x);
    saveM(); closePicker(); renderSlots();
    toast(replace ? `✓ Rush ${K.slot + 1} remplacé (script et consigne gardés)` : `✓ Rush ${M.rushes.length} ajouté — écris dessous ${M.audio ? 'ce que dit l\'audio' : 'sa voix off'} et sa consigne`);
    const i = replace ? K.slot : M.rushes.indexOf(x);
    return setTimeout(() => document.querySelector(`textarea[data-f="script"][data-i="${i}"]`)?.focus(), 50);
  }
  P.inserts.push({ itemId: K.item.id, fileId: K.ver.id, title: K.item.title, category: K.item.category, path: K.ver.path,
    t0: whole ? 0 : K.t0, t1: whole ? 0 : K.t1, note: $('#pk-note').value.trim() });
  renderInserts(); closePicker();
  toast('✓ Vidéo ajoutée à la demande — écris maintenant ce que tu veux en faire');
  setTimeout(() => $('#text').focus(), 50);
};

// ------------------------------------------------------------------ monter une vidéo
// chaque rush a son carré, et juste dessous son bout de script de voix off et sa consigne de montage
const M = (() => { try { return { title: '', rushes: [], consignes: '', audio: null, ...JSON.parse(localStorage.getItem('montage') || '{}') }; } catch { return { title: '', rushes: [], consignes: '', audio: null }; } })();
const saveM = () => localStorage.setItem('montage', JSON.stringify(M));
const words = t => ((t || '').trim().match(/\S+/g) || []).length;
const rushLen = x => x.t1 > x.t0 ? x.t1 - x.t0 : (x.dur || 0);
const secs = s => `${s.toFixed(1).replace('.', ',')} s`;
function renderMontage() {
  const grid = $('#grid');
  if (grid.querySelector('#mt')) return; // déjà affiché : on ne touche pas à ce qui est en train d'être écrit
  grid.innerHTML = `<div class="mt" id="mt">
    <div class="mt-sec"><h2>Ton audio de voix off</h2>
      <p class="hint">Dépose ici l'enregistrement de ta voix (mp3, m4a, wav… ou une vidéo du téléphone, on garde le son). C'est la bande son du montage : les rushes sont calés dessus.</p>
      <div id="mt-audio"></div><input type="file" id="mt-afile" accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.ogg,.opus,.flac" hidden></div>
    <div class="mt-sec"><h2>Les rushes, dans l'ordre</h2>
      <p class="hint">Clique sur un carré pour choisir un rush de la bibliothèque (et le passage à garder). Sous chaque rush, écris le passage de ton audio qui tombe dessus et ta consigne de montage pour ce plan. Glisse les carrés pour changer l'ordre.</p>
      <div class="cols" id="slots"></div><div class="mt-total" id="mt-total"></div></div>
    <div class="mt-sec"><h2>Consignes pour toute la vidéo <small class="muted">(optionnel)</small></h2>
      <p class="hint">Ce qui vaut pour l'ensemble : musique, format, textes à l'écran, fin…</p>
      <textarea id="mt-cons" rows="3" placeholder="Ex. : gros texte jaune sur les mots clés. Tout ce que tu laisses vide, je le choisis moi-même."></textarea></div>
    <div class="mt-sec"><h2>Nom de la vidéo <small class="muted">(optionnel)</small></h2>
      <input class="mt-name" id="mt-title" placeholder="Ex. : Pousse avec les jambes" autocomplete="off"></div>
    <div class="mt-send"><button class="primary" id="mt-send"><svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-3-7z"/></svg>Envoyer le montage à Claude</button>
      <button class="ghost" id="mt-reset">Tout vider</button>
      <span class="muted">Le montage part comme une demande : tu le suis dans l'onglet Demandes, et la vidéo finie apparaît toute seule dans les Motions.</span></div>
  </div>`;
  $('#mt-cons').value = M.consignes; $('#mt-title').value = M.title;
  $('#mt-cons').oninput = e => { M.consignes = e.target.value; saveM(); };
  $('#mt-title').oninput = e => { M.title = e.target.value; saveM(); };
  $('#mt-send').onclick = sendMontage;
  $('#mt-reset').onclick = () => { if (!confirm('Vider l\'audio, tous les rushes, les textes et les consignes ?')) return; Object.assign(M, { title: '', rushes: [], consignes: '', audio: null }); saveM(); $('#grid').innerHTML = ''; renderMontage(); };
  $('#mt-afile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) uploadAudio(f); };
  renderAudio(); renderSlots();
}
function renderAudio() {
  const box = $('#mt-audio'); if (!box) return;
  if (!M.audio) {
    box.innerHTML = `<div class="adrop" id="adrop"><svg viewBox="0 0 24 24"><path d="M12 3v11M8 10l4 4 4-4M5 17v3h14v-3"/></svg><b>Glisse ton fichier audio ici</b><span>ou</span><button class="ghost" id="a-pick">Choisir un fichier…</button></div>`;
  } else {
    box.innerHTML = `<div class="afile"><svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
      <div class="ainfo"><b>${esc(M.audio.name)}</b><small>${dur(M.audio.dur)} de voix off</small></div>
      <audio controls preload="metadata" src="/audio/${M.audio.id}"></audio>
      <button class="ghost" id="a-pick">Remplacer</button><button class="ghost" id="a-del">Retirer</button></div>`;
    $('#a-del').onclick = () => { M.audio = null; saveM(); renderAudio(); renderSlots(); };
  }
  $('#a-pick').onclick = () => $('#mt-afile').click();
}
async function uploadAudio(f) {
  if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|mov|m4v|webm)$/i.test(f.name)) return toast('Ce n\'est pas un fichier audio 🙂');
  const box = $('#mt-audio'); if (box) box.innerHTML = `<div class="adrop busy"><b>Envoi de « ${esc(f.name)} »…</b></div>`;
  try {
    const r = await fetch('/api/montage-audio?name=' + encodeURIComponent(f.name), { method: 'POST', body: f });
    const d = await r.json(); if (d.error) throw new Error(d.error);
    M.audio = d; saveM(); toast(`✓ Audio ajouté (${dur(d.dur)})`);
  } catch (err) { toast('Oups : ' + esc(err.message)); }
  renderAudio(); renderSlots();
}
// glisser un fichier audio n'importe où sur l'écran « Monter une vidéo »
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => {
  if (S.view !== 'montage' || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); document.querySelector('#adrop')?.classList.toggle('over', t === 'dragover');
  if (t === 'drop' && e.dataTransfer.files[0]) uploadAudio(e.dataTransfer.files[0]);
}));
window.addEventListener('dragleave', e => { if (!e.relatedTarget) document.querySelector('#adrop')?.classList.remove('over'); });
const voiceHint = x => { const n = words(x.script); return n ? `${n} mots · ≈ ${secs(n / 2.6)} de parole · image ${secs(rushLen(x))}` : `image ${secs(rushLen(x))}`; };
function renderSlots() {
  const box = $('#slots'); if (!box) return;
  const n = Math.max(4, M.rushes.length + 1);
  box.innerHTML = Array.from({ length: n }, (_, i) => {
    const x = M.rushes[i];
    if (!x) return `<div class="col"><button class="slot empty" data-i="${i}" title="Ajouter un rush"><span>${i + 1}</span><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>`;
    return `<div class="col"><div class="slot full" draggable="true" data-i="${i}" title="Cliquer pour remplacer · glisser pour déplacer">
      <img src="/thumb/${x.fileId}.jpg" alt=""><span class="n">${i + 1}</span><button class="x" data-del="${i}" title="Retirer">✕</button>
      <div class="cap">${esc(x.title)}<small>${x.t1 > x.t0 ? `${tc(x.t0)} → ${tc(x.t1)}` : `tout le clip (${dur(x.dur)})`}</small></div></div>
      <label>${M.audio ? 'Ce que dit l\'audio ici' : 'Voix off'}</label><textarea data-f="script" data-i="${i}" rows="4" placeholder="${M.audio ? 'Les mots de ton audio qui tombent sur ce plan… (vide = je répartis moi-même)' : 'Ce que la voix dit sur ce plan… (vide = je choisis)'}">${esc(x.script || '')}</textarea>
      <div class="vh" data-vh="${i}">${voiceHint(x)}</div>
      <label>Consigne</label><textarea data-f="consigne" data-i="${i}" rows="3" placeholder="Ex. : ralenti, zoom sur les pieds, texte « bras tendus »… (vide = je choisis)">${esc(x.consigne || '')}</textarea>
      ${mtGifs(x, i)}</div>`;
  }).join('');
  mtTotal();
}
function mtTotal() {
  const tot = M.rushes.reduce((a, x) => a + rushLen(x), 0);
  const vw = M.rushes.reduce((a, x) => a + words(x.script), 0);
  $('#mt-total').textContent = M.rushes.length ? `${M.rushes.length} rush${M.rushes.length > 1 ? 'es' : ''} · ≈ ${dur(tot)} d'images · ${M.audio ? `audio de ${dur(M.audio.dur)}${tot < M.audio.dur ? ' (il manque des images : les rushes seront ralentis ou recadrés)' : ''}` : vw ? `≈ ${dur(vw / 2.6)} de voix off` : 'pas encore de voix off'}` : '';
}
let mtDrag = null;
$('#grid').addEventListener('input', e => {
  const t = e.target; if (S.view !== 'montage' || !t.dataset.f) return;
  const x = M.rushes[+t.dataset.i]; if (!x) return;
  x[t.dataset.f] = t.value; saveM();
  if (t.dataset.f === 'script') { const h = document.querySelector(`[data-vh="${t.dataset.i}"]`); if (h) h.textContent = voiceHint(x); mtTotal(); }
});
$('#grid').addEventListener('click', e => {
  if (S.view !== 'montage') return;
  const del = e.target.closest('[data-del]');
  if (del) { if ((M.rushes[+del.dataset.del].script || M.rushes[+del.dataset.del].consigne) && !confirm('Retirer ce rush avec son script et sa consigne ?')) return; M.rushes.splice(+del.dataset.del, 1); saveM(); return renderSlots(); }
  const sl = e.target.closest('.slot'); if (!sl) return;
  openPicker('montage', sl.classList.contains('full') ? +sl.dataset.i : M.rushes.length);
});
$('#grid').addEventListener('dragstart', e => { const sl = e.target.closest('.slot.full'); if (!sl) return; mtDrag = +sl.dataset.i; sl.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('#grid').addEventListener('dragover', e => { const sl = e.target.closest('.slot.full'); if (mtDrag == null || !sl) return; e.preventDefault(); document.querySelectorAll('.slot.over').forEach(x => x.classList.remove('over')); sl.classList.add('over'); });
$('#grid').addEventListener('drop', e => {
  const sl = e.target.closest('.slot.full'); if (mtDrag == null || !sl) return; e.preventDefault();
  const to = +sl.dataset.i; const [x] = M.rushes.splice(mtDrag, 1); M.rushes.splice(to, 0, x); mtDrag = null; saveM(); renderSlots();
});
$('#grid').addEventListener('dragend', () => { mtDrag = null; document.querySelectorAll('.slot.dragging,.slot.over').forEach(x => x.classList.remove('dragging', 'over')); });
async function sendMontage() {
  if (!M.rushes.length) return toast('Ajoute au moins un rush 🙂');
  if (!M.audio && !M.rushes.some(x => (x.script || '').trim())) return toast('Dépose ton audio de voix off en haut 🙂');
  const btn = $('#mt-send'); btn.disabled = true;
  try {
    const d = await api('/api/montage', { method: 'POST', body: { title: M.title.trim(), rushes: M.rushes, consignes: M.consignes.trim(), audio: M.audio } });
    if (d.error) throw new Error(d.error);
    try { await navigator.clipboard.writeText(d.prompt); } catch {}
    Object.assign(M, { title: '', rushes: [], consignes: '', audio: null }); saveM();
    S.reqs = await api('/api/requests'); counts();
    $('#grid').innerHTML = ''; goView('requests');
    toast('✓ Montage envoyé à Claude — tu le suis ici, la vidéo apparaîtra toute seule dans les Motions', 7000);
  } catch (err) { toast('Oups : ' + esc(err.message)); }
  btn.disabled = false;
}

// ------------------------------------------------------------------ bruitages
// bibliothèque (onglet Bruitages) + bruitages placés sur la vidéo dans une demande de changement
const FX = { list: [], cat: null, q: '', at: 0, playing: null, audio: new Audio() };
const SFX_ORDER = ['Mes sons', 'Transitions', 'Impacts', 'Pops et clics', 'Appli et interface', 'Montées et tension', 'Effets', 'Escalade'];
const PLAY_I = '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', STOP_I = '<svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg>';
async function loadSfx() { const l = await api('/api/sfx'); const o = c => (SFX_ORDER.indexOf(c) + 1) || 99; FX.list = l.sort((a, b) => o(a.cat) - o(b.cat) || a.cat.localeCompare(b.cat, 'fr') || a.name.localeCompare(b.name, 'fr')); $('#n-sfx').textContent = FX.list.length || ''; }
const sfxCats = () => [...new Set(FX.list.map(x => x.cat))].sort((a, b) => ((SFX_ORDER.indexOf(a) + 1) || 99) - ((SFX_ORDER.indexOf(b) + 1) || 99) || a.localeCompare(b, 'fr'));
const nrm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FAVCAT = '★ Favoris';
const sfxFilter = (cat, q) => FX.list.filter(x => (!cat || (cat === FAVCAT ? x.fav : x.cat === cat)) && (!q || nrm(x.name + ' ' + x.cat).includes(nrm(q))));
const nFav = () => FX.list.filter(x => x.fav).length;
async function toggleFav(id) {
  const x = FX.list.find(s => s.id === id); if (!x) return;
  const r = await api(`/api/sfx/${id}/fav`, { method: 'POST', body: { fav: !x.fav } }); if (r.error) return toast('Oups : ' + esc(r.error));
  x.fav = r.fav;
  toast(x.fav ? `★ « ${esc(x.name)} » ajouté aux favoris` : `« ${esc(x.name)} » retiré des favoris`, 2200);
  if (S.view === 'sfx' && $('#player').hidden) { renderCats(); render(); }
  if (!$('#sfxpk').hidden) renderSfxPick();
}
function playSfx(id, vol = 1) {
  const a = FX.audio;
  if (FX.playing === id && !a.paused) { a.pause(); FX.playing = null; return markPlaying(); }
  a.src = '/sfx/' + id; a.volume = Math.min(1, vol); a.play().catch(() => {}); FX.playing = id; markPlaying();
}
FX.audio.addEventListener('ended', () => { FX.playing = null; markPlaying(); });
function markPlaying() { document.querySelectorAll('[data-play]').forEach(b => { const on = b.dataset.play === FX.playing; b.classList.toggle('on', on); b.innerHTML = on ? STOP_I : PLAY_I; }); }
const sfxTile = (x, pick) => `<div class="fx${x.fav ? ' isfav' : ''}" data-fx="${x.id}"><button type="button" class="fx-play" data-play="${x.id}" title="Écouter">${PLAY_I}</button>
  <div class="fx-i"><b>${esc(x.name)}</b><span>${esc(x.cat)} · ${secs(x.dur)}</span></div>
  <button type="button" class="fx-star${x.fav ? ' on' : ''}" data-fav="${x.id}" title="${x.fav ? 'Retirer des favoris' : 'Mettre en favori'}">${x.fav ? '★' : '☆'}</button>
  ${pick ? `<button type="button" class="mini fx-add" data-place="${x.id}">Placer</button>` : x.mine ? `<button type="button" class="fx-del" data-delfx="${x.id}" title="Supprimer ce son">✕</button>` : ''}</div>`;

// onglet Bruitages
function renderSfxLib() {
  const l = sfxFilter(S.cat, S.q), cs = S.cat === FAVCAT ? [] : sfxCats().filter(c => l.some(x => x.cat === c));
  const favs = S.cat ? (S.cat === FAVCAT ? l : []) : l.filter(x => x.fav);
  $('#grid').innerHTML = `<div class="fxlib">
    <div class="adrop fx-drop" id="fx-drop"><svg viewBox="0 0 24 24"><path d="M12 3v11M8 10l4 4 4-4M5 17v3h14v-3"/></svg><div><b>Ajoute tes propres sons</b><span>Glisse des fichiers ici (mp3, wav, m4a…) : ils vont dans « Mes sons ».</span></div><button class="ghost" id="fx-pick">Choisir des fichiers…</button></div>
    <p class="hint">Clique sur ▶ pour écouter. Pour mettre un son dans une vidéo : ouvre-la, place-toi au bon moment et clique sur « Ajouter un bruitage » dans la demande de changement.</p>
    ${favs.length ? `<div class="group"><h2 class="fav-h">${FAVCAT} <span>${favs.length}</span></h2><div class="fx-grid">${favs.map(x => sfxTile(x)).join('')}</div></div>` : S.cat === FAVCAT ? '<div class="empty">Pas encore de favoris : clique sur ☆ à côté d\'un son pour le garder ici.</div>' : ''}
    ${cs.length ? cs.map(c => { const g = l.filter(x => x.cat === c); return `<div class="group"><h2>${esc(c)} <span>${g.length}</span></h2><div class="fx-grid">${g.map(x => sfxTile(x)).join('')}</div></div>`; }).join('') : (favs.length || S.cat === FAVCAT ? '' : '<div class="empty">Aucun son ne correspond.</div>')}</div>`;
  markPlaying();
}
$('#grid').addEventListener('click', async e => {
  if (S.view !== 'sfx') return;
  const st = e.target.closest('[data-fav]'); if (st) return toggleFav(st.dataset.fav);
  const pl = e.target.closest('[data-play]'); if (pl) return playSfx(pl.dataset.play);
  if (e.target.closest('#fx-pick')) return $('#fx-file').click();
  const del = e.target.closest('[data-delfx]');
  if (del) { const x = FX.list.find(s => s.id === del.dataset.delfx); if (!confirm(`Supprimer « ${x.name} » de tes sons ?`)) return; const r = await api('/api/sfx/' + x.id, { method: 'DELETE' }); if (r.error) return toast('Oups : ' + esc(r.error)); await loadSfx(); renderCats(); render(); }
});
async function uploadSfx(files) {
  let ok = 0;
  for (const f of files) {
    if (!/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) { toast(`« ${esc(f.name)} » n'est pas un son (mp3, wav, m4a, aac, ogg, flac)`); continue; }
    toast(`Ajout de « ${esc(f.name)} »…`, 2000);
    const d = await fetch('/api/sfx?name=' + encodeURIComponent(f.name), { method: 'POST', body: f }).then(r => r.json()).catch(err => ({ error: err.message }));
    if (d.error) toast('Oups : ' + esc(d.error)); else ok++;
  }
  await loadSfx();
  if (S.view === 'sfx' && $('#player').hidden) { renderCats(); render(); }
  if (!$('#sfxpk').hidden) { FX.cat = ok ? 'Mes sons' : FX.cat; renderSfxPick(); }
  if (ok) toast(`✓ ${ok} son${ok > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''} dans « Mes sons »`);
}
$('#fx-file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) uploadSfx(f); };
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => {
  const on = (S.view === 'sfx' && $('#player').hidden) || !$('#sfxpk').hidden;
  if (!on || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); document.querySelector('#fx-drop')?.classList.toggle('over', t === 'dragover');
  if (t === 'drop' && e.dataTransfer.files.length) uploadSfx([...e.dataTransfer.files]);
}));

// choisir un bruitage depuis le lecteur
const rushAt = t => ((S.item?.montage?.plans || {})[S.ver?.id] || []).find(x => t >= x.start && t < x.end)?.rush || null;
function openSfxPick() {
  FX.at = V.currentTime; V.pause(); setPinning(false);
  if (FX.cat === undefined || FX.first !== false) { FX.first = false; if (nFav()) FX.cat = FAVCAT; } // à la première ouverture : les favoris d'abord
  $('#fx-head').textContent = `Ajouter un bruitage à ${tc(FX.at)}`;
  $('#sfxpk').hidden = false; renderSfxPick(); setTimeout(() => $('#fx-q').focus(), 30);
}
function renderSfxPick() {
  $('#fx-cats').innerHTML = `<button type="button" data-fc="" class="${!FX.cat ? 'on' : ''}">Tout</button><button type="button" data-fc="${FAVCAT}" class="fav-cat ${FX.cat === FAVCAT ? 'on' : ''}">${FAVCAT} (${nFav()})</button>` + sfxCats().map(c => `<button type="button" data-fc="${esc(c)}" class="${FX.cat === c ? 'on' : ''}">${esc(c)}</button>`).join('');
  const l = sfxFilter(FX.cat, FX.q);
  if (!FX.cat) l.sort((a, b) => b.fav - a.fav); // favoris en premier
  $('#fx-body').innerHTML = l.length ? `<div class="fx-grid">${l.map(x => sfxTile(x, true)).join('')}</div>` : `<div class="empty">${FX.cat === FAVCAT && !FX.q ? 'Pas encore de favoris : clique sur ☆ à côté d\'un son pour le garder ici.' : 'Aucun son ne correspond.'}</div>`;
  markPlaying();
}
function closeSfxPick() { FX.audio.pause(); FX.playing = null; $('#sfxpk').hidden = true; }
$('#b-sfx').onclick = openSfxPick;
$('#fx-close').onclick = closeSfxPick;
$('#fx-imp').onclick = () => $('#fx-file').click();
$('#sfxpk').addEventListener('mousedown', e => { if (e.target.id === 'sfxpk') closeSfxPick(); });
$('#fx-q').addEventListener('input', e => { FX.q = e.target.value; renderSfxPick(); });
$('#fx-cats').addEventListener('click', e => { const b = e.target.closest('[data-fc]'); if (b) { FX.cat = b.dataset.fc || null; renderSfxPick(); } });
$('#fx-body').addEventListener('click', e => {
  const st = e.target.closest('[data-fav]'); if (st) return toggleFav(st.dataset.fav);
  const pl = e.target.closest('[data-play]'); if (pl) return playSfx(pl.dataset.play);
  const tile = e.target.closest('[data-place]') || (e.detail === 2 && e.target.closest('.fx'));
  if (!tile) return;
  const x = FX.list.find(s => s.id === (tile.dataset.place || tile.dataset.fx)); if (!x) return;
  P.sfx.push({ id: x.id, name: x.name, cat: x.cat, dur: x.dur, t: FX.at, vol: 1, note: '' }); P.sfx.sort((a, b) => a.t - b.t);
  closeSfxPick(); renderSfx();
  toast(`✓ « ${esc(x.name)} » placé à ${tc(FX.at)} — lance la lecture pour l'entendre avec la vidéo`);
});

// bruitages placés dans la demande
function renderSfx() {
  $('#sfx-list').innerHTML = P.sfx.map((x, i) => `<div class="sfx-item">
    <button type="button" class="fx-play" data-play="${x.id}" data-i="${i}" title="Écouter">${PLAY_I}</button>
    <div class="sfx-m"><b>${esc(x.name)}</b>
      <div class="sfx-r"><button type="button" class="mini tsg" data-go="${i}" title="Aller à ce moment">⏱ ${tc(x.t)}</button><button type="button" class="mini" data-here="${i}" title="Déplacer le son au moment affiché dans la vidéo">Caler ici</button>${RE.mode === 'rush' && rushAt(x.t) ? `<span class="sfx-rush">rush ${rushAt(x.t)}</span>` : ''}</div>
      <label class="sfx-vol">Volume <input type="range" min="10" max="150" step="5" value="${Math.round(x.vol * 100)}" data-vol="${i}"><em>${Math.round(x.vol * 100)} %</em></label>
      <input class="sfx-note" data-note="${i}" placeholder="Précision (optionnel)" value="${esc(x.note)}"></div>
    <button type="button" class="x" data-rm="${i}" title="Retirer">✕</button></div>`).join('');
  const d = V.duration || S.ver?.dur || 1;
  $('#sfxmarks').innerHTML = P.sfx.map(x => `<i style="left:${100 * x.t / d}%" title="${esc(x.name)} · ${tc(x.t)}"></i>`).join('');
  $('#b-sfx-l').textContent = P.sfx.length ? `Ajouter un autre bruitage à ${tc(V.currentTime)}` : `Ajouter un bruitage à ${tc(V.currentTime)}`;
  markPlaying();
}
$('#sfx-list').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +(b.dataset.i ?? b.dataset.go ?? b.dataset.here ?? b.dataset.rm), x = P.sfx[i]; if (!x) return;
  if (b.dataset.play) return playSfx(x.id, x.vol);
  if (b.dataset.go != null) { V.pause(); V.currentTime = x.t; }
  if (b.dataset.here != null) { x.t = V.currentTime; P.sfx.sort((a, c) => a.t - c.t); renderSfx(); }
  if (b.dataset.rm != null) { P.sfx.splice(i, 1); renderSfx(); }
});
$('#sfx-list').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.vol != null) { P.sfx[+t.dataset.vol].vol = +t.value / 100; t.nextElementSibling.textContent = t.value + ' %'; }
  if (t.dataset.note != null) P.sfx[+t.dataset.note].note = t.value;
});
V.addEventListener('timeupdate', () => { if (S.item) $('#b-sfx-l').textContent = `${P.sfx.length ? 'Ajouter un autre bruitage' : 'Ajouter un bruitage'} à ${tc(V.currentTime)}`; });
// pré-écoute : pendant la lecture, chaque bruitage placé se déclenche à son moment
let fxLast = 0;
V.addEventListener('play', () => { fxLast = V.currentTime - 0.01; });
(function fxLoop() {
  if (S.item && P.sfx.length && !V.paused && !V.muted) {
    const t = V.currentTime;
    for (const x of P.sfx) if (x.t > fxLast && x.t <= t && t - x.t < 0.3) { const a = new Audio('/sfx/' + x.id); a.volume = Math.min(1, x.vol); a.play().catch(() => {}); }
  }
  fxLast = V.currentTime; requestAnimationFrame(fxLoop);
})();

// ---------------------------------------------------------------- ajouter mes propres clips
const CL = { busy: null };
function clipDrop() {
  if (CL.busy) return `<div class="adrop clip-drop busy" id="clip-drop"><b>${esc(CL.busy)}</b></div>`;
  return `<div class="adrop clip-drop" id="clip-drop"><svg viewBox="0 0 24 24"><path d="M12 3v11M8 10l4 4 4-4M5 17v3h14v-3"/></svg><div><b>Ajoute tes clips de grimpe</b><span>Glisse tes vidéos ici (mp4, mov…) : elles sont copiées dans « Mes clips » et utilisables dans tes montages.</span></div><button class="ghost" id="clip-pick">Choisir des vidéos…</button></div>`;
}
function setClipBusy(t) { CL.busy = t; const d = $('#clip-drop'); if (d) d.outerHTML = clipDrop(); }
function sendClip(f, i, n) {
  return new Promise(ok => {
    const x = new XMLHttpRequest(); x.open('POST', '/api/clips?name=' + encodeURIComponent(f.name));
    const lbl = n > 1 ? ` (${i}/${n})` : '';
    x.upload.onprogress = e => { if (e.lengthComputable) setClipBusy(e.loaded < e.total ? `Envoi de « ${f.name} »${lbl} : ${Math.round(e.loaded / e.total * 100)} %` : `Préparation de « ${f.name} »${lbl} (vignette, lecture)…`); };
    x.onload = () => { try { ok(JSON.parse(x.responseText)); } catch { ok({ error: 'réponse illisible' }); } };
    x.onerror = () => ok({ error: 'envoi interrompu' });
    x.send(f);
  });
}
async function uploadClips(files) {
  if (CL.busy) return toast('Un envoi est déjà en cours, attends qu\'il finisse 🙂');
  const vids = files.filter(f => /\.(mp4|mov|m4v|webm)$/i.test(f.name));
  files.filter(f => !vids.includes(f)).forEach(f => toast(`« ${esc(f.name)} » n'est pas une vidéo (mp4, mov, m4v, webm)`));
  if (!vids.length) return;
  let ok = 0;
  for (const [i, f] of vids.entries()) {
    setClipBusy(`Envoi de « ${f.name} »…`);
    const d = await sendClip(f, i + 1, vids.length);
    if (d.error) toast('Oups : ' + esc(d.error)); else ok++;
  }
  CL.busy = null;
  S.cat_ = await api('/api/catalog'); counts();
  if (S.view === 'clips' && $('#player').hidden) { if (ok) S.cat = 'Mes clips'; renderCats(); render(); }
  if (ok) toast(`✓ ${ok} clip${ok > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''} dans « Mes clips »`);
}
$('#clip-file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) uploadClips(f); };
$('#grid').addEventListener('click', async e => {
  if (S.view !== 'clips') return;
  if (e.target.closest('#clip-pick')) return $('#clip-file').click();
  const del = e.target.closest('[data-delclip]'); if (!del) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const c = S.cat_.clips.find(x => x.id === del.dataset.delclip);
  if (!c || !confirm(`Supprimer « ${c.title} » de « Mes clips » ?\n\nLe fichier copié dans la médiathèque sera effacé (ta vidéo d'origine n'est pas touchée).`)) return;
  const r = await api('/api/clips/' + c.id, { method: 'DELETE' }); if (r.error) return toast('Oups : ' + esc(r.error));
  S.cat_ = await api('/api/catalog'); counts(); renderCats(); render(); toast('Clip supprimé');
}, true);
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => {
  if (S.view !== 'clips' || !$('#player').hidden || !$('#picker').hidden) return;
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); document.querySelector('#clip-drop')?.classList.toggle('over', t === 'dragover');
  if (t === 'drop' && e.dataTransfer.files.length) uploadClips([...e.dataTransfer.files]);
}));

// ---------------------------------------------------------------- mes dossiers (rangement libre, les fichiers ne bougent pas)
const D = { folders: [] };
let DRAG = null, DRAGDIR = null;
const dirsV = () => D.folders.filter(f => f.view === S.view);
const dirById = id => D.folders.find(f => f.id === id);
const dirKids = id => dirsV().filter(f => (f.parent || null) === id).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
const dirOf = itemId => dirsV().find(f => f.items.includes(itemId));
const dirItems = f => f.items.map(findItem).filter(Boolean);
const dirDesc = id => dirKids(id).flatMap(k => [k.id, ...dirDesc(k.id)]);
const dirPath = f => { const l = []; for (let x = f; x; x = x.parent ? dirById(x.parent) : null) l.unshift(x); return l; };
function dirTree(parent, depth) {
  return dirKids(parent).map(f => `<button data-dir="${f.id}" draggable="true" class="dir ${S.dir === f.id ? 'on' : ''}" style="padding-left:${12 + depth * 14}px"><i>${S.dir === f.id ? '📂' : '📁'}</i><b>${esc(f.name)}</b><span>${dirItems(f).length || ''}</span></button>` + dirTree(f.id, depth + 1)).join('');
}
async function saveDirs() {
  const r = await api('/api/dossiers', { method: 'PUT', body: { folders: D.folders } }).catch(() => null);
  if (!r?.folders) return toast('Oups : le rangement n\'a pas pu être enregistré');
  D.folders = r.folders;
}
const redraw = () => { renderCats(); render(); };
async function newFolder(parent, withItem) {
  const name = (prompt(parent ? `Nom du sous-dossier dans « ${dirById(parent).name} » :` : 'Nom du nouveau dossier :', 'Nouveau dossier') || '').trim(); if (!name) return null;
  const f = { id: Math.random().toString(36).slice(2, 10), name, parent: parent || null, view: S.view, items: [] };
  D.folders.push(f);
  if (withItem) { dirsV().forEach(x => x.items = x.items.filter(i => i !== withItem)); f.items.push(withItem); }
  await saveDirs(); redraw(); toast(`📁 Dossier « ${esc(name)} » créé${withItem ? ' et vidéo rangée dedans' : ''}`); return f.id;
}
async function moveTo(fid, itemId) {
  const f = dirById(fid); if (!f) return;
  if (f.items.includes(itemId)) return;
  dirsV().forEach(x => x.items = x.items.filter(i => i !== itemId)); f.items.push(itemId);
  await saveDirs(); redraw(); toast(`Rangé dans « ${esc(f.name)} »`);
}
async function unfile(itemId) { dirsV().forEach(x => x.items = x.items.filter(i => i !== itemId)); await saveDirs(); redraw(); toast('Retiré du dossier (la vidéo reste dans la médiathèque)'); }
async function moveDir(id, parent) {
  if (id === parent || (parent && dirDesc(id).includes(parent))) return toast('Impossible de ranger un dossier dans lui-même');
  const f = dirById(id); if ((f.parent || null) === (parent || null)) return;
  f.parent = parent || null; await saveDirs(); redraw(); toast(parent ? `« ${esc(f.name)} » déplacé dans « ${esc(dirById(parent).name)} »` : `« ${esc(f.name)} » remis à la racine`);
}
function dirBtn(b) {
  if (b.dataset.dirnew != null) { newFolder(b.dataset.dirnew || null).then(id => { if (id && b.dataset.dirnew) { S.dir = b.dataset.dirnew; redraw(); } }); return true; }
  if (b.dataset.dir) { S.dir = b.dataset.dir; S.cat = null; closeCtx(); redraw(); $('#grid').scrollTop = 0; return true; }
  if (b.dataset.dirgo != null) { S.dir = b.dataset.dirgo || null; redraw(); return true; }
  if (b.dataset.dirren) { const f = dirById(b.dataset.dirren); const n = (prompt('Nouveau nom du dossier :', f.name) || '').trim(); if (n && n !== f.name) { f.name = n; saveDirs().then(redraw); } return true; }
  if (b.dataset.dirdel) {
    const f = dirById(b.dataset.dirdel); const sub = dirDesc(f.id);
    if (!confirm(`Supprimer le dossier « ${f.name} »${sub.length ? ` et ses ${sub.length} sous-dossier(s)` : ''} ?\n\nLes vidéos ne sont pas supprimées : elles restent dans la médiathèque, simplement plus rangées.`)) return true;
    const gone = new Set([f.id, ...sub]); D.folders = D.folders.filter(x => !gone.has(x.id));
    if (gone.has(S.dir)) S.dir = f.parent || null; saveDirs().then(redraw); return true;
  }
  return false;
}
function renderDir() {
  const f = dirById(S.dir); const grid = $('#grid'); const cls = S.view === 'clips' ? 'grid clips in-dir' : 'grid in-dir';
  const q = S.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let list = dirItems(f).filter(i => !q || (i.title + ' ' + i.category + ' ' + (i.tag || '') + ' ' + i.name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q));
  if (S.sort !== 'cat') list.sort({ new: (a, b) => b.date - a.date, old: (a, b) => a.date - b.date, az: (a, b) => a.title.localeCompare(b.title, 'fr') }[S.sort]);
  const crumbs = `<button data-dirgo="">Mes dossiers</button>` + dirPath(f).map((x, i, a) => ` <em>›</em> ${i === a.length - 1 ? `<b>${esc(x.name)}</b>` : `<button data-dirgo="${x.id}">${esc(x.name)}</button>`}`).join('');
  const kids = dirKids(f.id);
  grid.innerHTML = `<div class="dir-bar"><div class="crumbs">${crumbs}</div><span class="grow"></span>
      <button class="ghost sm" data-dirnew="${f.id}">+ Sous-dossier</button><button class="ghost sm" data-dirren="${f.id}">Renommer</button><button class="ghost sm" data-dirdel="${f.id}">Supprimer le dossier</button></div>` +
    (kids.length ? `<div class="dir-tiles">${kids.map(k => `<button class="dir-tile" data-dir="${k.id}"><i>📁</i><b>${esc(k.name)}</b><span>${dirItems(k).length} vidéo${dirItems(k).length > 1 ? 's' : ''}${dirKids(k.id).length ? ` · ${dirKids(k.id).length} dossier(s)` : ''}</span></button>`).join('')}</div>` : '') +
    (list.length ? `<div class="dir-hint">${S.sort === 'cat' ? 'Glisse les vidéos pour changer leur ordre · ' : ''}clic droit sur une vidéo pour la ranger ailleurs</div><div class="${cls}">${list.map(card).join('')}</div>`
      : `<div class="empty">${q ? 'Rien ne correspond.' : 'Ce dossier est vide.<br>Glisse des vidéos sur son nom dans la barre de gauche, ou fais un clic droit sur une vidéo → « Ranger dans… ».'}</div>`);
}
$('#grid').addEventListener('click', e => { const b = e.target.closest('[data-dir],[data-dirgo],[data-dirnew],[data-dirren],[data-dirdel]'); if (b && (S.view === 'motions' || S.view === 'clips')) dirBtn(b); });
// glisser-déposer : vidéo → dossier, vidéo → nouvelle place, dossier → dossier
document.addEventListener('dragstart', e => {
  const c = e.target.closest?.('.card[data-id]'); const d = e.target.closest?.('.cats [data-dir]');
  if (c && (S.view === 'motions' || S.view === 'clips')) { DRAG = c.dataset.id; e.dataTransfer.setData('text/plain', 'video'); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); document.body.classList.add('dragging-vid'); }
  else if (d) { DRAGDIR = d.dataset.dir; e.dataTransfer.setData('text/plain', 'dossier'); e.dataTransfer.effectAllowed = 'move'; document.body.classList.add('dragging-vid'); }
});
const clearOver = () => document.querySelectorAll('.over-dir,.drop-before,.drop-after').forEach(x => x.classList.remove('over-dir', 'drop-before', 'drop-after'));
document.addEventListener('dragover', e => {
  if (!DRAG && !DRAGDIR) return;
  const t = e.target.closest?.('[data-dir],[data-dirdrop]'); const c = DRAG && S.dir && S.sort === 'cat' && e.target.closest?.('.in-dir .card[data-id]');
  clearOver();
  if (t && t.dataset.dir !== DRAGDIR && !(DRAG && t.dataset.dirdrop != null)) { e.preventDefault(); t.classList.add('over-dir'); }
  else if (c && c.dataset.id !== DRAG) { e.preventDefault(); const r = c.getBoundingClientRect(); c.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after'); }
});
document.addEventListener('drop', async e => {
  if (!DRAG && !DRAGDIR) return;
  const t = e.target.closest?.('[data-dir],[data-dirdrop]'); const c = DRAG && S.dir && e.target.closest?.('.in-dir .card[data-id]');
  const item = DRAG, dir = DRAGDIR; const before = c?.classList.contains('drop-before'); clearOver();
  if (t) { e.preventDefault(); if (item && t.dataset.dir) await moveTo(t.dataset.dir, item); else if (dir) await moveDir(dir, t.dataset.dir || null); return; }
  if (c && item && c.dataset.id !== item) {
    e.preventDefault(); const f = dirById(S.dir);
    const l = f.items.filter(i => i !== item); dirsV().forEach(x => { if (x !== f) x.items = x.items.filter(i => i !== item); });
    let k = l.indexOf(c.dataset.id); if (!before) k++; l.splice(k, 0, item); f.items = l; await saveDirs(); redraw();
  }
});
document.addEventListener('dragend', () => { DRAG = DRAGDIR = null; clearOver(); document.querySelectorAll('.card.dragging').forEach(x => x.classList.remove('dragging')); document.body.classList.remove('dragging-vid'); });
// clic droit sur une vidéo : ranger dans…
function closeCtx() { $('#ctx')?.remove(); }
$('#grid').addEventListener('contextmenu', e => {
  const c = e.target.closest('.card[data-id]'); if (!c || !(S.view === 'motions' || S.view === 'clips')) return;
  e.preventDefault(); closeCtx(); const id = c.dataset.id; const cur = dirOf(id); const it = findItem(id);
  const tree = (p, d) => dirKids(p).map(f => `<button data-ctxdir="${f.id}" style="padding-left:${12 + d * 14}px" class="${cur?.id === f.id ? 'cur' : ''}">${cur?.id === f.id ? '✓' : '📁'} ${esc(f.name)}</button>` + tree(f.id, d + 1)).join('');
  const m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx';
  m.innerHTML = `<div class="ctx-h">${esc(it.title)}</div><div class="ctx-l">Ranger dans…</div>${tree(null, 0)}<button data-ctxnew>＋ Nouveau dossier…</button>${cur ? `<hr><button data-ctxout>Retirer de « ${esc(cur.name)} »</button>` : ''}<hr><button data-ctxopen>▶ Ouvrir la vidéo</button>`;
  document.body.appendChild(m);
  const r = m.getBoundingClientRect(); m.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
  m.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; closeCtx();
    if (b.dataset.ctxdir) moveTo(b.dataset.ctxdir, id); else if (b.dataset.ctxnew != null) newFolder(null, id); else if (b.dataset.ctxout != null) unfile(id); else if (b.dataset.ctxopen != null) openItem(it); };
});
document.addEventListener('mousedown', e => { if (!e.target.closest('#ctx')) closeCtx(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCtx(); });
$('#grid').addEventListener('scroll', closeCtx);

load();

// ------------------------------------------------------------------ GIF
// bibliothèque (onglet GIF), GIF placés sur la vidéo dans une demande, GIF par rush dans « Monter une vidéo »
// chaque GIF montre d'abord une image fixe ; il ne s'anime que lorsqu'il est visible à l'écran (moins lourd pour le PC)
const GX = { list: [], cat: null, q: '', at: 0, target: null };
const GIF_ORDER = ['Mes GIF', 'Réactions', 'Mèmes cultes', 'Victoire et fête', 'Effort et sport', 'Stickers et émojis'];
const GIF_POS = ['haut gauche', 'haut centre', 'haut droite', 'centre gauche', 'centre', 'centre droite', 'bas gauche', 'bas centre', 'bas droite'];
const GIF_WHEN = [['début', 'au début du plan'], ['milieu', 'au milieu du plan'], ['fin', 'à la fin du plan'], ['tout', 'tout le plan']];
const gOrd = c => (GIF_ORDER.indexOf(c) + 1) || 99;
async function loadGifs() { const l = await api('/api/gifs'); GX.list = l.sort((a, b) => gOrd(a.cat) - gOrd(b.cat) || a.cat.localeCompare(b.cat, 'fr') || a.name.localeCompare(b.name, 'fr')); $('#n-gifs').textContent = GX.list.length || ''; }
const gifCats = () => [...new Set(GX.list.map(x => x.cat))].sort((a, b) => gOrd(a) - gOrd(b) || a.localeCompare(b, 'fr'));
const gifFilter = (cat, q) => GX.list.filter(x => (!cat || (cat === FAVCAT ? x.fav : x.cat === cat)) && (!q || nrm(x.name + ' ' + x.cat).includes(nrm(q))));
const nGifFav = () => GX.list.filter(x => x.fav).length;
function gxRetry(img) {
  const n = +(img.dataset.n || 0) + 1; img.dataset.n = n; if (n > 120) return;
  setTimeout(() => { if (img.isConnected) img.src = img.src.replace(/\?.*$/, '') + '?r=' + n; }, n < 4 ? 700 : 1500);
}
const gifImg = (id, cls = '') => `<img class="${cls}" loading="lazy" src="/gif/${id}/image" data-gid="${id}" alt="" onerror="gxRetry(this)" onload="this.classList.add('ok')">`;
// animation seulement à l'écran : on précharge l'aperçu animé, puis on remet l'image fixe quand le GIF sort de l'écran
const GXR = {};
const gxIO = new IntersectionObserver(es => es.forEach(e => gxAnim(e.target, e.isIntersecting)), { rootMargin: '80px' });
function gxAnim(img, on) {
  if (!img.isConnected) return gxIO.unobserve(img);
  img.dataset.vis = on ? '1' : ''; clearTimeout(img._t);
  const id = img.dataset.gid;
  if (!on) { if (img.src.includes('/apercu')) { img.onerror = null; img.src = `/gif/${id}/image`; } return; }
  if (img.src.includes('/apercu')) return;
  if (GXR[id]) { img.onerror = null; img.src = GXR[id]; return; }
  const n = (img._n = (img._n || 0) + 1), pre = new Image();
  pre.onload = () => { GXR[id] = pre.src; if (img.dataset.vis && img.isConnected) { img.onerror = null; img.src = pre.src; } };
  pre.onerror = () => { if (n < 80) img._t = setTimeout(() => img.dataset.vis && gxAnim(img, true), 2500); };
  pre.src = `/gif/${id}/apercu?r=${n}`;
}
new MutationObserver(() => document.querySelectorAll('img[data-gid]:not([data-io])').forEach(i => { i.dataset.io = '1'; gxIO.observe(i); }))
  .observe(document.body, { childList: true, subtree: true });
const gifTile = (x, pick) => `<div class="gx${x.fav ? ' isfav' : ''}" data-gx="${x.id}" title="${esc(x.name)}${pick ? ' — double-clic pour le choisir' : ''}">
  <div class="gx-im">${gifImg(x.id)}</div>
  <div class="gx-i"><b>${esc(x.name)}</b>
    <button type="button" class="fx-star${x.fav ? ' on' : ''}" data-gfav="${x.id}" title="${x.fav ? 'Retirer des favoris' : 'Mettre en favori'}">${x.fav ? '★' : '☆'}</button>
    ${pick ? `<button type="button" class="mini gx-add" data-gplace="${x.id}">Choisir</button>` : x.mine ? `<button type="button" class="fx-del" data-delgx="${x.id}" title="Supprimer ce GIF">✕</button>` : ''}</div></div>`;
async function toggleGifFav(id) {
  const x = GX.list.find(g => g.id === id); if (!x) return;
  const r = await api(`/api/gifs/${id}/fav`, { method: 'POST', body: { fav: !x.fav } }); if (r.error) return toast('Oups : ' + esc(r.error));
  x.fav = r.fav;
  toast(x.fav ? `★ « ${esc(x.name)} » ajouté aux favoris` : `« ${esc(x.name)} » retiré des favoris`, 2200);
  if (S.view === 'gifs' && $('#player').hidden) { renderCats(); render(); }
  if (!$('#gifpk').hidden) renderGifPick();
}

// onglet GIF
function renderGifLib() {
  const l = gifFilter(S.cat, S.q), cs = S.cat === FAVCAT ? [] : gifCats().filter(c => l.some(x => x.cat === c));
  const favs = S.cat ? (S.cat === FAVCAT ? l : []) : l.filter(x => x.fav);
  const none = '<div class="empty">Pas encore de favoris : clique sur ☆ sous un GIF pour le garder ici.</div>';
  $('#grid').innerHTML = `<div class="fxlib">
    <div class="adrop fx-drop" id="gx-drop"><svg viewBox="0 0 24 24"><path d="M12 3v11M8 10l4 4 4-4M5 17v3h14v-3"/></svg><div><b>Ajoute tes propres GIF</b><span>Glisse des fichiers .gif ici : ils vont dans « Mes GIF ».</span></div><button class="ghost" id="gx-pick">Choisir des fichiers…</button></div>
    <p class="hint">Pour mettre un GIF dans une vidéo : ouvre-la, place-toi au bon moment et clique sur « Ajouter un GIF » dans la demande de changement. Dans « Monter une vidéo », chaque rush a son bouton « + GIF ».</p>
    ${favs.length ? `<div class="group"><h2 class="fav-h">${FAVCAT} <span>${favs.length}</span></h2><div class="gx-grid">${favs.map(x => gifTile(x)).join('')}</div></div>` : S.cat === FAVCAT ? none : ''}
    ${cs.length ? cs.map(c => { const g = l.filter(x => x.cat === c); return `<div class="group"><h2>${esc(c)} <span>${g.length}</span></h2><div class="gx-grid">${g.map(x => gifTile(x)).join('')}</div></div>`; }).join('') : (favs.length || S.cat === FAVCAT ? '' : '<div class="empty">Aucun GIF ne correspond.</div>')}</div>`;
}
$('#grid').addEventListener('click', async e => {
  if (S.view !== 'gifs') return;
  const st = e.target.closest('[data-gfav]'); if (st) return toggleGifFav(st.dataset.gfav);
  if (e.target.closest('#gx-pick')) return $('#gif-file').click();
  const del = e.target.closest('[data-delgx]');
  if (del) { const x = GX.list.find(g => g.id === del.dataset.delgx); if (!confirm(`Supprimer « ${x.name} » de tes GIF ?`)) return; const r = await api('/api/gifs/' + x.id, { method: 'DELETE' }); if (r.error) return toast('Oups : ' + esc(r.error)); await loadGifs(); renderCats(); render(); }
});
async function uploadGifs(files) {
  let ok = 0;
  for (const f of files) {
    if (!/\.gif$/i.test(f.name)) { toast(`« ${esc(f.name)} » n'est pas un GIF`); continue; }
    toast(`Ajout de « ${esc(f.name)} »…`, 2000);
    const d = await fetch('/api/gifs?name=' + encodeURIComponent(f.name), { method: 'POST', body: f }).then(r => r.json()).catch(err => ({ error: err.message }));
    if (d.error) toast('Oups : ' + esc(d.error)); else ok++;
  }
  await loadGifs();
  if (S.view === 'gifs' && $('#player').hidden) { renderCats(); render(); }
  if (!$('#gifpk').hidden) { GX.cat = ok ? 'Mes GIF' : GX.cat; renderGifPick(); }
  if (ok) toast(`✓ ${ok} GIF ajouté${ok > 1 ? 's' : ''} dans « Mes GIF »`);
}
$('#gif-file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) uploadGifs(f); };
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => {
  const on = (S.view === 'gifs' && $('#player').hidden) || !$('#gifpk').hidden;
  if (!on || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); document.querySelector('#gx-drop')?.classList.toggle('over', t === 'dragover');
  if (t === 'drop' && e.dataTransfer.files.length) uploadGifs([...e.dataTransfer.files]);
}));

// fenêtre de choix d'un GIF : pour la demande ouverte (au moment affiché) ou pour un rush du montage
function openGifPick(target) {
  GX.target = target;
  if (target.kind === 'ask') { GX.at = V.currentTime; V.pause(); setPinning(false); }
  if (GX.first !== false) { GX.first = false; if (nGifFav()) GX.cat = FAVCAT; }
  $('#gx-head').textContent = target.kind === 'ask' ? `Ajouter un GIF à ${tc(GX.at)}` : `GIF pour le rush ${target.i + 1}`;
  $('#gifpk').hidden = false; renderGifPick(); setTimeout(() => $('#gx-q').focus(), 30);
}
function renderGifPick() {
  $('#gx-cats').innerHTML = `<button type="button" data-gc="" class="${!GX.cat ? 'on' : ''}">Tout</button><button type="button" data-gc="${FAVCAT}" class="fav-cat ${GX.cat === FAVCAT ? 'on' : ''}">${FAVCAT} (${nGifFav()})</button>` + gifCats().map(c => `<button type="button" data-gc="${esc(c)}" class="${GX.cat === c ? 'on' : ''}">${esc(c)}</button>`).join('');
  const l = gifFilter(GX.cat, GX.q);
  if (!GX.cat) l.sort((a, b) => b.fav - a.fav);
  $('#gx-body').innerHTML = l.length ? `<div class="gx-grid">${l.map(x => gifTile(x, true)).join('')}</div>` : `<div class="empty">${GX.cat === FAVCAT && !GX.q ? 'Pas encore de favoris : clique sur ☆ sous un GIF pour le garder ici.' : 'Aucun GIF ne correspond.'}</div>`;
  $('#gx-body').scrollTop = 0;
}
function closeGifPick() { $('#gifpk').hidden = true; $('#gx-body').innerHTML = ''; }
$('#b-gif').onclick = () => openGifPick({ kind: 'ask' });
$('#gx-close').onclick = closeGifPick;
$('#gx-imp').onclick = () => $('#gif-file').click();
$('#gifpk').addEventListener('mousedown', e => { if (e.target.id === 'gifpk') closeGifPick(); });
$('#gx-q').addEventListener('input', e => { GX.q = e.target.value; renderGifPick(); });
$('#gx-cats').addEventListener('click', e => { const b = e.target.closest('[data-gc]'); if (b) { GX.cat = b.dataset.gc || null; renderGifPick(); } });
$('#gx-body').addEventListener('click', e => {
  const st = e.target.closest('[data-gfav]'); if (st) return toggleGifFav(st.dataset.gfav);
  const tile = e.target.closest('[data-gplace]') || (e.detail === 2 && e.target.closest('.gx'));
  if (!tile) return;
  const x = GX.list.find(g => g.id === (tile.dataset.gplace || tile.dataset.gx)); if (!x) return;
  const g = { id: x.id, name: x.name, cat: x.cat, dur: 2, pos: 'centre', size: 40, note: '' };
  const tg = GX.target; closeGifPick();
  if (tg.kind === 'ask') {
    P.gifs.push({ ...g, t: GX.at }); P.gifs.sort((a, b) => a.t - b.t); renderGifs();
    toast(`✓ « ${esc(x.name)} » placé à ${tc(GX.at)} — lance la lecture pour le voir sur la vidéo`);
  } else {
    const r = M.rushes[tg.i]; if (!r) return;
    (r.gifs ||= []).push({ ...g, when: 'début' }); saveM(); renderSlots();
    toast(`✓ « ${esc(x.name)} » ajouté au rush ${tg.i + 1}`);
  }
});

// GIF placés dans la demande (aperçu en direct par-dessus la vidéo)
const posSel = (v, attrs) => `<select class="gi-sel" ${attrs} title="Position sur l'image">${GIF_POS.map(p => `<option${p === v ? ' selected' : ''}>${p}</option>`).join('')}</select>`;
function renderGifs() {
  $('#gif-list').innerHTML = P.gifs.map((x, i) => `<div class="sfx-item gif-item">
    ${gifImg(x.id, 'gi-th')}
    <div class="sfx-m"><b>${esc(x.name)}</b>
      <div class="sfx-r"><button type="button" class="mini tsg" data-ggo="${i}" title="Aller à ce moment">⏱ ${tc(x.t)}</button><button type="button" class="mini" data-ghere="${i}" title="Faire commencer le GIF au moment affiché dans la vidéo">Caler ici</button>${RE.mode === 'rush' && rushAt(x.t) ? `<span class="sfx-rush">rush ${rushAt(x.t)}</span>` : ''}</div>
      <div class="gi-row"><label>Durée <input type="number" min="0.5" max="30" step="0.5" value="${x.dur}" data-gdur="${i}"> s</label>${posSel(x.pos, `data-gpos="${i}"`)}</div>
      <label class="sfx-vol">Taille <input type="range" min="10" max="100" step="5" value="${x.size}" data-gsize="${i}"><em>${x.size} %</em></label>
      <input class="sfx-note" data-gnote="${i}" placeholder="Précision (optionnel)" value="${esc(x.note)}"></div>
    <button type="button" class="x" data-grm="${i}" title="Retirer">✕</button></div>`).join('');
  const d = V.duration || S.ver?.dur || 1;
  $('#gifmarks').innerHTML = P.gifs.map(x => `<i style="left:${100 * x.t / d}%;width:${100 * x.dur / d}%" title="${esc(x.name)} · ${tc(x.t)}"></i>`).join('');
  gifLabel(); gifOverlay(true);
}
const gifLabel = () => { $('#b-gif-l').textContent = `${P.gifs.length ? 'Ajouter un autre GIF' : 'Ajouter un GIF'} à ${tc(V.currentTime)}`; };
$('#gif-list').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +(b.dataset.ggo ?? b.dataset.ghere ?? b.dataset.grm), x = P.gifs[i]; if (!x) return;
  if (b.dataset.ggo != null) { V.pause(); V.currentTime = x.t; }
  if (b.dataset.ghere != null) { x.t = V.currentTime; P.gifs.sort((a, c) => a.t - c.t); renderGifs(); }
  if (b.dataset.grm != null) { P.gifs.splice(i, 1); renderGifs(); }
});
['input', 'change'].forEach(ev => $('#gif-list').addEventListener(ev, e => {
  const t = e.target, d = t.dataset;
  if (d.gsize != null) { P.gifs[+d.gsize].size = +t.value; t.nextElementSibling.textContent = t.value + ' %'; }
  if (d.gdur != null && +t.value > 0) P.gifs[+d.gdur].dur = Math.min(30, Math.max(0.5, +t.value));
  if (d.gpos != null) P.gifs[+d.gpos].pos = t.value;
  if (d.gnote != null) P.gifs[+d.gnote].note = t.value;
  if (ev === 'change' && d.gdur != null) renderGifs(); else gifOverlay(true);
}));
// place le GIF comme il sera dans la vidéo : position (haut/centre/bas × gauche/centre/droite) et largeur en % de l'image
function gifStyle(x) {
  const v = x.pos.startsWith('haut') ? 'top:5%' : x.pos.startsWith('bas') ? 'bottom:7%' : 'top:50%';
  const h = x.pos.endsWith('gauche') ? 'left:4%' : x.pos.endsWith('droite') ? 'right:4%' : 'left:50%';
  const tx = h === 'left:50%' ? '-50%' : '0', ty = v === 'top:50%' ? '-50%' : '0';
  return `width:${x.size}%;${v};${h};transform:translate(${tx},${ty})`;
}
function gifOverlay(force) {
  const box = $('#gif-ov'); if (!box) return;
  const t = V.currentTime, on = S.item ? P.gifs.filter(x => t >= x.t && t < x.t + x.dur) : [];
  const key = on.map(x => x.id + x.pos + x.size).join('|');
  if (!force && box.dataset.k === key) return; box.dataset.k = key;
  const old = new Map([...box.children].map(img => [img.dataset.id, img]));
  box.replaceChildren(...on.map(x => { const img = old.get(x.id) || Object.assign(document.createElement('img'), { src: '/gif/' + x.id, alt: '' }); img.dataset.id = x.id; img.style.cssText = gifStyle(x); return img; }));
}
V.addEventListener('timeupdate', () => { if (S.item) { gifLabel(); gifOverlay(); } });
V.addEventListener('seeked', () => gifOverlay());
(function gifLoop() { if (S.item && P.gifs.length && !V.paused) gifOverlay(); requestAnimationFrame(gifLoop); })();

// GIF d'un rush dans « Monter une vidéo »
function mtGifs(x, i) {
  return `<div class="mt-gifs">${(x.gifs || []).map((g, j) => `<div class="mt-gif">${gifImg(g.id, 'gi-th')}<div class="mt-gm"><b>${esc(g.name)}</b>
      <div class="gi-row"><select class="gi-sel" data-mg="${i}" data-j="${j}" data-k="when" title="Quand">${GIF_WHEN.map(([v, l]) => `<option value="${v}"${v === g.when ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${g.when === 'tout' ? '' : `<label><input type="number" min="0.5" max="30" step="0.5" value="${g.dur}" data-mg="${i}" data-j="${j}" data-k="dur"> s</label>`}</div>
      <div class="gi-row">${posSel(g.pos, `data-mg="${i}" data-j="${j}" data-k="pos"`)}<label class="gi-size"><input type="range" min="10" max="100" step="5" value="${g.size}" data-mg="${i}" data-j="${j}" data-k="size"><em>${g.size} %</em></label></div></div>
    <button type="button" class="x" data-mgrm="${i}" data-j="${j}" title="Retirer ce GIF">✕</button></div>`).join('')}
    <button type="button" class="mini mt-addgif" data-mgadd="${i}">+ GIF</button></div>`;
}
$('#grid').addEventListener('click', e => {
  if (S.view !== 'montage') return;
  const a = e.target.closest('[data-mgadd]'); if (a) return openGifPick({ kind: 'rush', i: +a.dataset.mgadd });
  const r = e.target.closest('[data-mgrm]'); if (r) { M.rushes[+r.dataset.mgrm]?.gifs?.splice(+r.dataset.j, 1); saveM(); renderSlots(); }
});
['input', 'change'].forEach(ev => $('#grid').addEventListener(ev, e => {
  const t = e.target, d = t.dataset; if (S.view !== 'montage' || d.mg == null) return;
  const g = M.rushes[+d.mg]?.gifs?.[+d.j]; if (!g) return;
  if (d.k === 'size') { g.size = +t.value; t.nextElementSibling.textContent = t.value + ' %'; }
  else if (d.k === 'dur') { if (+t.value > 0) g.dur = Math.min(30, Math.max(0.5, +t.value)); }
  else g[d.k] = t.value;
  saveM(); if (ev === 'change' && d.k === 'when') renderSlots();
}));

// ------------------------------------------------------------------ « Lancer Claude » : une session Claude en arrière-plan traite la demande
const CX = { at: 0, st: null };
async function claudeState(force) {
  if (!force && CX.st && Date.now() - CX.at < 15e3) return CX.st;
  CX.st = await api('/api/claude').catch(() => null); CX.at = Date.now(); return CX.st;
}
const claudeSess = r => r.claude?.id && CX.st?.sessions?.find(x => x.id === r.claude.id);
// la session tourne-t-elle encore ? (inconnue tant que l'état n'est pas chargé)
const claudeAlive = r => { const s = claudeSess(r); return !!s && s.state !== 'done' && s.status !== 'exited'; };
function claudeBtns(r) {
  if (r.status === 'faite') return '';
  if (r.claude?.id && (claudeAlive(r) || !CX.st)) return `<button class="ghost sm" data-act="clog">Voir où il en est</button>`;
  return `<button class="sm cl-go" data-act="claude">▶ Lancer Claude</button>`;
}
function claudeLine(r) {
  if (!r.claude?.id || r.status === 'faite') return '';
  const since = new Date(r.claude.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (!CX.st || claudeAlive(r)) return `<div class="cl-run"><i></i>Claude travaille dessus depuis ${since}. Tu peux fermer la médiathèque : il continue tout seul.</div>`;
  return `<div class="cl-run off">La session Claude lancée à ${since} s'est arrêtée sans finir. Regarde <a href="#" data-act="clog">ce qu'il a fait</a>, ou relance-la.</div>`;
}
async function launchClaude(r, btn) {
  btn.disabled = true; btn.textContent = 'Démarrage…';
  const d = await api(`/api/requests/${r.id}/claude`, { method: 'POST' });
  if (d.error === 'login') {
    btn.disabled = false; btn.textContent = '▶ Lancer Claude';
    if (confirm('Avant la première fois, il faut connecter Claude sur ce PC (une seule fois).\n\nOuvrir la fenêtre de connexion ? Connecte-toi avec ton compte Claude dans le navigateur qui s\'ouvre, puis reclique sur « Lancer Claude ».')) await api('/api/claude/login', { method: 'POST' });
    return;
  }
  if (d.error) { btn.disabled = false; btn.textContent = '▶ Lancer Claude'; return toast('Oups : ' + esc(d.error), 6000); }
  toast('▶ Claude s\'est mis au travail sur « ' + esc(r.title || 'la demande') + ' ». Le résultat arrivera ici tout seul.', 6000);
  await claudeState(true); S.reqs = await api('/api/requests'); counts(); render();
}
async function showClaudeLog(r) {
  const box = document.createElement('div'); box.className = 'cl-log';
  box.innerHTML = `<div class="cl-card"><div class="cl-h"><b>Ce que fait Claude : ${esc(r.title || '')}</b><button class="ghost sm" data-x>Fermer</button></div><pre>Chargement…</pre></div>`;
  document.body.appendChild(box);
  const pre = box.querySelector('pre');
  const load = async () => { const d = await api(`/api/requests/${r.id}/claude/log`).catch(() => ({ error: 'pas de réponse' })); if (!box.isConnected) return; pre.textContent = d.text || d.error || '(rien pour l\'instant)'; pre.scrollTop = pre.scrollHeight; };
  const t = setInterval(load, 5000); load();
  const close = () => { clearInterval(t); box.remove(); };
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-x]')) close(); });
}
// état des sessions Claude : rafraîchi quand l'onglet Demandes est ouvert et qu'une demande est en cours
setInterval(async () => {
  if (!S.reqs.some(r => r.claude?.id && r.status !== 'faite')) return;
  const before = JSON.stringify(CX.st?.sessions || null);
  await claudeState(true);
  if (JSON.stringify(CX.st?.sessions || null) !== before && S.view === 'requests' && $('#player').hidden) render();
}, 15e3);
claudeState().then(() => { if (S.view === 'requests' && $('#player').hidden) render(); });
// ------------------------------------------------------------------ points et zones sur la barre du bas (+ note au clic droit)
const TM = { pop: null, start: null };
const tmLabel = m => m.t1 != null ? `${tc(m.t)} → ${tc(m.t1)}` : tc(m.t);
function renderTMarks() {
  const d = V.duration || S.ver?.dur || 1;
  $('#tmarks').innerHTML = P.marks.map((m, i) => m.t1 != null
    ? `<i data-tm="${i}" class="${m.note ? 'has' : ''}" style="left:${100 * m.t / d}%;width:${100 * (m.t1 - m.t) / d}%" title="${esc(`Zone ${i + 1} · ${tmLabel(m)}${m.note ? ' — ' + m.note : ' — clic droit pour une note'}`)}"><span>${i + 1}</span></i>`
    : `<b data-tm="${i}" class="${m.note ? 'has' : ''}${m === TM.start ? ' start' : ''}" style="left:${100 * m.t / d}%" title="${esc(`Point ${i + 1} · ${tc(m.t)}${m.note ? ' — ' + m.note : ' — clic droit pour une note'}`)}">${i + 1}</b>`).join('');
  $('#tm-list').innerHTML = P.marks.map((m, i) => `<li><b class="${m.t1 != null ? 'z' : ''}">${i + 1}</b><em data-tmgo="${i}" title="Aller à ce moment">${tmLabel(m)}</em><input data-tmn="${i}" placeholder="Note pour ce changement…" value="${esc(m.note)}"><button type="button" data-tmdel="${i}" title="Retirer">✕</button></li>`).join('');
}
function tmSort() { const keep = TM.pop ? P.marks[TM.pop.i] : null; P.marks.sort((a, b) => a.t - b.t || (a.t1 ?? a.t) - (b.t1 ?? b.t)); if (keep) TM.pop.i = P.marks.indexOf(keep); return keep; }
function tmAddPoint(t, pop) {
  const m = { t: Math.round(t * 100) / 100, t1: null, note: '' };
  P.marks.push(m); tmSort(); renderTMarks();
  if (pop) tmOpen(P.marks.indexOf(m));
  return m;
}
function tmAddZone(a, b, pop) {
  let m = P.marks.find(x => x.t1 != null && Math.abs(x.t - a) < 0.05 && Math.abs(x.t1 - b) < 0.05);
  if (!m) { m = { t: Math.round(a * 100) / 100, t1: Math.round(b * 100) / 100, note: '' }; P.marks.push(m); tmSort(); renderTMarks(); }
  if (pop) tmOpen(P.marks.indexOf(m));
  return m;
}
// petite fenêtre de note, posée au-dessus du repère
function tmOpen(i) {
  tmClose(); V.pause();
  const m = P.marks[i]; if (!m) return;
  const el = document.querySelector(`#tmarks [data-tm="${i}"]`), r = (el || TL).getBoundingClientRect();
  const box = document.createElement('div'); box.className = 'tm-pop';
  box.innerHTML = `<div class="tm-ph"><b>${m.t1 != null ? 'Zone' : 'Point'} ${i + 1}</b><span>${tmLabel(m)}</span></div>
    <textarea rows="3" placeholder="Ce que tu veux changer ici…">${esc(m.note)}</textarea>
    <div class="tm-pb"><button type="button" class="ghost sm" data-tmx="del">Supprimer</button><span class="grow"></span><button type="button" class="primary sm" data-tmx="ok">OK</button></div>`;
  document.body.appendChild(box);
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  box.style.top = Math.max(8, r.top - h - 10) + 'px';
  TM.pop = { box, i };
  const ta = box.querySelector('textarea');
  ta.addEventListener('input', () => { const x = P.marks[TM.pop.i]; if (x) { x.note = ta.value; renderTMarksSoft(); } });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); tmClose(); } });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-tmx]'); if (!b) return;
    if (b.dataset.tmx === 'del') { P.marks.splice(TM.pop.i, 1); TM.pop = null; box.remove(); renderTMarks(); return; }
    tmClose();
  });
  setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 20);
}
// pendant la frappe : met à jour la liste sans la redessiner (garde le curseur)
function renderTMarksSoft() {
  const i = TM.pop?.i; const inp = document.querySelector(`#tm-list input[data-tmn="${i}"]`); if (inp) inp.value = P.marks[i].note;
  const el = document.querySelector(`#tmarks [data-tm="${i}"]`); if (el) el.classList.toggle('has', !!P.marks[i].note);
}
function tmClose() { if (!TM.pop) return; TM.pop.box.remove(); TM.pop = null; renderTMarks(); }
document.addEventListener('mousedown', e => { if (TM.pop && !e.target.closest('.tm-pop') && !e.target.closest('#timeline')) tmClose(); });
window.addEventListener('resize', tmClose);
TL.addEventListener('dblclick', e => { if (e.target.closest('.h') || e.target.closest('[data-tm]')) return; tmAddPoint(tAt(e.clientX), true); });
// clic droit : le 1er pose un point de départ, le 2e pose le second point et crée la zone entre les deux (avec sa note)
TL.addEventListener('contextmenu', e => {
  e.preventDefault(); drag = null;
  const t = tAt(e.clientX), mk = e.target.closest('[data-tm]');
  const s = TM.start; TM.start = null;
  const si = s ? P.marks.indexOf(s) : -1;
  if (si >= 0) {
    if (Math.abs(t - s.t) < 0.15) { renderTMarks(); return tmOpen(si); } // même endroit : on garde un simple point
    P.marks.splice(si, 1);
    const a = Math.min(s.t, t), b = Math.max(s.t, t);
    const z = { t: Math.round(a * 100) / 100, t1: Math.round(b * 100) / 100, note: s.note || '' };
    P.marks.push(z); tmSort(); renderTMarks(); V.pause(); setSel(z.t, z.t1); V.currentTime = z.t; $("#toast").classList.remove("on");
    return tmOpen(P.marks.indexOf(z));
  }
  if (mk) return tmOpen(+mk.dataset.tm);
  tmClose(); V.pause(); V.currentTime = t;
  TM.start = tmAddPoint(t, false); renderTMarks();
  toast('Point posé. <b>Clic droit à un autre endroit</b> pour créer la zone entre les deux (Échap = garder juste ce point).', 4500);
});
$('#b-tpt').onclick = () => tmAddPoint(V.currentTime, true);
$('#b-tzone').onclick = () => { if (P.t0 == null || P.t1 == null) return toast('Sélectionne d\'abord une zone en glissant sur la barre du bas'); tmAddZone(P.t0, P.t1, true); };
$('#tm-list').addEventListener('input', e => { const i = e.target.dataset.tmn; if (i != null && P.marks[i]) { P.marks[i].note = e.target.value; const el = document.querySelector(`#tmarks [data-tm="${i}"]`); if (el) el.classList.toggle('has', !!e.target.value); } });
$('#tm-list').addEventListener('click', e => {
  const del = e.target.closest('[data-tmdel]'); if (del) { tmClose(); P.marks.splice(+del.dataset.tmdel, 1); return renderTMarks(); }
  const go = e.target.closest('[data-tmgo]'); if (go) { const m = P.marks[+go.dataset.tmgo]; V.pause(); if (m.t1 != null) setSel(m.t, m.t1); V.currentTime = m.t; }
});

// ------------------------------------------------------------------ brouillon : tout ce qui est rempli reste, même en changeant de vidéo ou de page
let DRAFT_LAST = '';
function draftGet(id) { try { return JSON.parse(localStorage.getItem('brouillon:' + id) || 'null'); } catch { return null; } }
function draftData() {
  return { ver: S.ver?.id, mode: RE.mode, text: $('#text').value, types: [...P.types], pins: P.pins, marks: P.marks, sfx: P.sfx, gifs: P.gifs, inserts: P.inserts, ch: RE.ch, repl: RE.repl, t0: P.t0, t1: P.t1 };
}
const draftEmpty = d => !d.text.trim() && !d.types.length && !d.pins.length && !d.marks.length && !d.sfx.length && !d.gifs.length && !d.inserts.length && !Object.values(d.ch).some(v => (v || '').trim()) && !Object.keys(d.repl).length;
function draftSave() {
  if (!S.item) return;
  const d = draftData(), j = JSON.stringify(d); if (j === DRAFT_LAST) return; DRAFT_LAST = j;
  const empty = draftEmpty(d);
  try { empty ? localStorage.removeItem('brouillon:' + S.item.id) : localStorage.setItem('brouillon:' + S.item.id, j); } catch {}
  $('#draft-st').textContent = empty ? '' : '✓ Brouillon gardé automatiquement'; $('#b-draft-clear').hidden = empty;
}
function draftRestore(d) {
  DRAFT_LAST = '';
  if (!d) { $('#draft-st').textContent = ''; $('#b-draft-clear').hidden = true; return; }
  P.pins = d.pins || []; P.marks = d.marks || []; P.sfx = d.sfx || []; P.gifs = d.gifs || []; P.inserts = d.inserts || [];
  RE.ch = d.ch || {}; RE.repl = d.repl || {};
  P.types = new Set(d.types || []); document.querySelectorAll('#types button').forEach(b => b.classList.toggle('on', P.types.has(b.textContent)));
  $('#text').value = d.text || '';
  if (S.item.montage && d.mode) setAskMode(d.mode);
  renderPins(); renderTMarks(); renderSfx(); renderGifs(); renderInserts();
  P.t0 = d.t0 ?? null; P.t1 = d.t1 ?? null; setSel(P.t0, P.t1);
  if (!draftEmpty({ ...d, text: d.text || '', types: d.types || [], pins: P.pins, marks: P.marks, sfx: P.sfx, gifs: P.gifs, inserts: P.inserts, ch: RE.ch, repl: RE.repl })) toast('Brouillon retrouvé : tout ce que tu avais mis est là', 3200);
  draftSave();
}
setInterval(draftSave, 700);
window.addEventListener('beforeunload', draftSave);
$('#b-draft-clear').onclick = () => {
  if (!confirm('Effacer tout ce que tu as rempli pour cette vidéo ?')) return;
  localStorage.removeItem('brouillon:' + S.item.id); tmClose(); resetAsk(); setAskMode(RE.mode); draftSave();
};
