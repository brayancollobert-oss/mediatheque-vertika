// Médiathèque Vertika — serveur local (aucune dépendance, Node 18+)
// Lance : node server.mjs   → http://localhost:4377
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 4377;
const APP = path.dirname(fileURLToPath(import.meta.url));
const BOOT = Date.now();
const PUB = path.join(APP, 'public');
const CACHE = path.join(APP, 'cache');
const DEM = path.join(APP, 'demandes');
const DESK = path.resolve(APP, '..', '..');            // ...\Desktop
const MD = path.join(DESK, 'motion-design');
const SA = path.join(DESK, 'Reels Style A - Résultats');
const SC = path.join(DESK, 'Reels Style C - Motion');
for (const d of ['thumb', 'proxy', 'frame']) fs.mkdirSync(path.join(CACHE, d), { recursive: true });
fs.mkdirSync(DEM, { recursive: true });

const VIDEO = /\.(mp4|mov|m4v|webm)$/i;
const sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

// ---------------------------------------------------------------- ffprobe (avec cache)
const PROBE_FILE = path.join(CACHE, 'probe.json');
let probeCache = {};
try { probeCache = JSON.parse(fs.readFileSync(PROBE_FILE, 'utf8')); } catch {}
function run(cmd, args) {
  return new Promise((res) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('close', code => res({ code, out, err }));
    p.on('error', e => res({ code: -1, out: '', err: String(e) }));
  });
}
async function probe(file, st) {
  const key = file + '|' + st.size + '|' + st.mtimeMs;
  if (probeCache[key]) return probeCache[key];
  const r = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height:stream_side_data=rotation:format=duration', '-of', 'json', file]);
  let info = { codec: '?', w: 0, h: 0, dur: 0 };
  try {
    const j = JSON.parse(r.out); const s = j.streams?.[0] || {};
    let w = s.width || 0, h = s.height || 0;
    const rot = Math.abs(Number(s.side_data_list?.find(x => x.rotation != null)?.rotation || 0));
    if (rot === 90 || rot === 270) [w, h] = [h, w];
    info = { codec: s.codec_name || '?', w, h, dur: Number(j.format?.duration || 0) };
  } catch {}
  probeCache[key] = info;
  return info;
}

// ---------------------------------------------------------------- catalogue
const EXCLUDE = new Set(['Mes clips', 'marco-01', 'Marco', 'lolotte en vidéo', 'examples', 'node_modules', 'mediatheque', 'STUDIO-V2', 'templates', 'patterns', 'renders']);
const MOTION_CATS = ['Vertika · Style C (Motion)', 'Vertika · Style A', 'Vertika · Reels oct.–nov.', 'Climbeo', 'Clients & autres projets'];
const CLIPS_MINE = path.join(MD, 'Mes clips');   // clips ajoutés depuis la médiathèque
const CLIP_CATS = ['Mes clips', 'Vidéo escalade', 'Vidéo escalade 2', 'Escalade (WhatsApp)', 'Rushs des reels Vertika', 'Technique · bras tendus', 'Exercices matériel'];

function motionCat(name, origin) {
  if (origin === 'C') return MOTION_CATS[0];
  if (origin === 'A') return MOTION_CATS[1];
  if (/^climbeo/i.test(name)) return 'Climbeo';
  if (/^vertika-(motion-test|3-erreurs|pumped|fin)/i.test(name)) return MOTION_CATS[0];
  if (/^style-a/i.test(name)) return MOTION_CATS[1];
  if (/^(vertika-1\d|affiliation)/i.test(name)) return MOTION_CATS[2];
  return MOTION_CATS[4];
}
const pretty = s => { s = s.replace(/^\d+[-_ ]+/, '').replace(/[-_]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const TITLES = {
  'agents-immo': 'Agents immobiliers', 'maison-rhuys': 'Maison Rhuys', 'villa-panorama': 'Villa Panorama',
  'mavelo-presentation': 'Mavelo · présentation', 'mavelo-voix': 'Mavelo · version voix', 'mavelo-reel': 'Mavelo · reel',
  'supr-reel': 'Supr · Superprise', 'climbeo-01': 'Climbeo · présentation',
  'climbeo-cohesia': 'Cohésia (FR)', 'climbeo-cohesia-en': 'Cohésia (EN)', 'climbeo-cohesia-de': 'Cohésia (DE)',
  'climbeo-orgapro': 'Orga Pro (FR)', 'climbeo-orgapro-en': 'Orga Pro (EN)', 'climbeo-orgapro-de': 'Orga Pro (DE)',
  'style-a-video-1': 'Reel vidéo 1', 'vertika-3-erreurs': '3 erreurs en bloc (muet)', 'vertika-3-erreurs-voix': '3 erreurs en bloc (voix)',
  'vertika-fin': 'Fin commune Vertika (FR)', 'vertika-fin-en': 'Fin commune Vertika (EN)', 'vertika-motion-test': 'Test motion Style C',
  'vertika-pumped-en': 'Pumped after 10 moves (EN)', '03-en-training-by-feel': 'Training by feel (EN)',
  '06-exercices-tous-les-grimpeurs': 'Exercices pour tous les grimpeurs', 'affiliation-1': 'Affiliation 1', 'affiliation-2': 'Affiliation 2',
};
function titleFrom(dir, fallback) {
  const known = TITLES[path.basename(dir)]; if (known) return known;
  for (const f of ['DECISIONS.md']) {
    try {
      const head = fs.readFileSync(path.join(dir, f), 'utf8').split('\n')[0];
      const m = head.match(/«\s*([^»]{3,80}?)\s*»/);
      if (m) return m[1];
    } catch {}
  }
  return fallback;
}
function versionLabel(base, projName) {
  const v = base.match(/[-_]v(\d+)(?:[-_](\w+))?$/i);
  if (v) return 'v' + v[1] + (v[2] ? ' ' + v[2] : '');
  const pt = new Set(projName.toLowerCase().split(/[-_ ]+/));
  const rest = base.toLowerCase().split(/[-_ ]+/).filter(t => !pt.has(t));
  return rest.length ? rest.join(' ') : 'original';
}
function pickDefault(vs) {
  const ok = vs.filter(v => !/raw|muet|base|test/i.test(v.label));
  const pool = ok.length ? ok : vs;
  const num = v => { const m = v.label.match(/^v(\d+)/); return m ? Number(m[1]) : 0; };
  const withV = pool.filter(v => num(v) > 0 && !/\s/.test(v.label));
  if (withV.length) return withV.sort((a, b) => num(b) - num(a))[0].id;
  return pool.sort((a, b) => b.mtime - a.mtime)[0].id;
}
async function lsVideos(dir, recursive = false) {
  const out = [];
  let ents = []; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isFile() && VIDEO.test(e.name)) out.push(p);
    else if (recursive && e.isDirectory()) out.push(...await lsVideos(p, true));
  }
  return out;
}

let FILES = new Map();   // fileId -> {path, ...probe}
let CATALOG = { motions: [], clips: [] };
let scanning = null;

async function fileEntry(p, label) {
  const st = await fsp.stat(p);
  const info = await probe(p, st);
  const id = sha(p);
  const e = { id, path: p, label, size: st.size, mtime: st.mtimeMs, ...info, copies: [] };
  e.needsProxy = info.codec !== 'h264' || Math.max(info.w, info.h) > 1920 || st.size > 250e6;
  FILES.set(id, e);
  return e;
}

async function scan() {
  const files = new Map(); const prevFiles = FILES; FILES = files;
  const motions = []; const bySize = new Map();
  try {
    // 1) projets motion-design/*/renders
    const projects = (await fsp.readdir(MD, { withFileTypes: true })).filter(e => e.isDirectory() && !EXCLUDE.has(e.name));
    const addProject = async (name, dir, vids, origin, lang = '') => {
      const versions = [];
      for (const p of vids) {
        const base = path.basename(p, path.extname(p));
        const st = await fsp.stat(p);
        const dup = bySize.get(st.size);
        if (dup) { dup.copies.push(p); continue; }
        const e = await fileEntry(p, lang ? (base.match(/[-_]v\d+/i) ? versionLabel(base.replace(/[-_]en$/i, ''), name) : 'original') : versionLabel(base, name));
        bySize.set(st.size, e); versions.push(e);
      }
      if (!versions.length) return;
      if (versions.some(v => /^v\d+$/.test(v.label)))
        versions.forEach(v => { if (!/^v\d/.test(v.label) && !/raw|muet|instagram|base|upload/.test(v.label)) v.label = 'v1'; });
      versions.sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }));
      motions.push({
        id: sha('item:' + dir + name + lang), kind: 'motion', name: name + (lang ? '-' + lang.toLowerCase() : ''), dir,
        title: titleFrom(dir, pretty(name)) + (lang ? ` (${lang})` : ''), category: motionCat(name, origin),
        versions, defaultVersion: pickDefault(versions),
        date: Math.max(...versions.map(v => v.mtime)),
      });
    };
    for (const e of projects) {
      const dir = path.join(MD, e.name);
      const vids = await lsVideos(path.join(dir, 'renders'));
      if (vids.length) await addProject(e.name, dir, vids);
    }
    const mr = path.join(MD, 'renders', 'mavelo-reel.mp4');
    if (fs.existsSync(mr)) await addProject('mavelo-reel', path.join(MD, 'mavelo-reel'), [mr]);
    // 2) dossiers de reels publiés (Style C puis Style A) : les copies identiques sont fusionnées
    for (const [root, origin] of [[path.join(SC, 'reels'), 'C'], [path.join(SA, 'reels'), 'A']]) {
      let ents = []; try { ents = await fsp.readdir(root, { withFileTypes: true }); } catch {}
      for (const e of ents.filter(e => e.isDirectory())) {
        const dir = path.join(root, e.name);
        // les versions anglaises (…-EN.mp4) forment une fiche à part « (EN) »
        const vids = await lsVideos(dir), isEn = p => /[-_]en(?:[-_]v\d+)?$/i.test(path.basename(p, path.extname(p)));
        await addProject(e.name, dir, vids.filter(p => !isEn(p)), origin);
        await addProject(e.name, dir, vids.filter(isEn), origin, 'EN');
      }
    }
    const sav = motions.find(m => m.name === 'style-a-video-1');
    for (const p of await lsVideos(path.join(SA, 'Vidéo 1'))) {
      const st = await fsp.stat(p); const dup = bySize.get(st.size);
      if (dup) dup.copies.push(p);
      else if (sav) { const e = await fileEntry(p, 'finale'); sav.versions.push(e); sav.defaultVersion = e.id; }
    }

    // 3) clips de grimpe
    const clips = []; const seen = new Set();
    const sources = [
      [CLIPS_MINE, 'Mes clips'],
      [path.join(SA, 'Vidéo escalade'), 'Vidéo escalade'], [path.join(MD, 'Vidéo escalade'), 'Vidéo escalade'],
      [path.join(SA, 'Vidéo escalade 2'), 'Vidéo escalade 2'], [path.join(MD, 'Vidéo escalade 2'), 'Vidéo escalade 2'],
      [path.join(SA, 'Escalade'), 'Escalade (WhatsApp)'], [path.join(SA, 'Moi'), 'Escalade (WhatsApp)'],
      [path.join(MD, 'Vertika 15'), 'Rushs des reels Vertika', 'Vertika 15'], [path.join(MD, 'vertika 16'), 'Rushs des reels Vertika', 'Vertika 16'],
      [path.join(MD, 'Vertika 17'), 'Rushs des reels Vertika', 'Vertika 17'], [path.join(MD, 'Vertika 18'), 'Rushs des reels Vertika', 'Vertika 18'],
      [path.join(MD, 'bras tendus', 'clip'), 'Technique · bras tendus'],
      [path.join(MD, 'transfert de bassin', 'clip'), 'Technique · transfert de bassin'],
      [path.join(DESK, 'Videos MP4'), 'Exercices matériel', null, true],
    ];
    for (const [dir, cat, tag, rec] of sources) {
      for (const p of await lsVideos(dir, rec)) {
        const st = await fsp.stat(p);
        const k = path.basename(p).toLowerCase() + '|' + st.size;
        if (seen.has(k)) { const c = clips.find(c => c.k === k); c?.versions[0].copies.push(p); continue; }
        seen.add(k);
        const e = await fileEntry(p, 'original');
        clips.push({
          k, id: sha('clip:' + p), kind: 'clip', dir: path.dirname(p), name: path.basename(p),
          title: clipTitle(p), category: cat, tag: tag || (rec ? path.basename(path.dirname(p)) : null),
          versions: [e], defaultVersion: e.id, date: clipDate(p, st), mine: cat === 'Mes clips',
        });
      }
    }
    clips.forEach(c => delete c.k);
    let wa = 0; clips.filter(c => c.category === 'Escalade (WhatsApp)').sort((a, b) => a.date - b.date)
      .forEach(c => { c.title = /[\\/]Moi[\\/]/.test(c.versions[0].path) ? 'Moi (WhatsApp)' : `Vidéo WhatsApp ${++wa}`; });
    clips.filter(c => c.tag && c.category.startsWith('Rushs')).forEach(c => { c.title = `Rush ${c.tag} · ${c.title.replace(/^Grimpe du /, '')}`; });
    const sig = sha([...FILES.values()].map(f => f.id + ':' + f.size + ':' + f.mtime).sort().join('|'));
    CATALOG = { sig, motions, clips, motionCats: MOTION_CATS, clipCats: [...CLIP_CATS, 'Technique · transfert de bassin'], scannedAt: Date.now() };
    fs.writeFileSync(PROBE_FILE, JSON.stringify(probeCache));
    { const all = [...FILES.values()].filter(f => f.needsProxy); proxyState.total = all.length; proxyState.done = all.filter(f => fs.existsSync(proxyPath(f))).length; }
    const thumbs = [...FILES.values()].map(f => frameJpg(f, (f.dur || 1) * 0.28, path.join(CACHE, 'thumb', f.id + '.jpg'), 420).catch(() => {}));
    Promise.all(thumbs).then(queueProxies);
  } catch (e) { FILES = prevFiles; throw e; }
}
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function clipDate(p, st) {
  const m = path.basename(p).match(/(20\d\d)[-_]?(\d\d)[-_]?(\d\d)[_-](\d\d)(\d\d)/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  return st.mtimeMs;
}
function clipTitle(p) {
  const b = path.basename(p, path.extname(p));
  const m = b.match(/(20\d\d)[-_]?(\d\d)[-_]?(\d\d)[_-](\d\d)(\d\d)/);
  if (m && /^(PXL|VID|20)/.test(b)) return `Grimpe du ${+m[3]} ${MOIS[+m[2] - 1]} ${m[1]} · ${m[4]}h${m[5]}`;
  if (/^WhatsA/i.test(b)) return 'Vidéo WhatsApp';
  return pretty(b);
}

// ---------------------------------------------------------------- vignettes, images, proxys
let jobs = 0; const waiting = [];
const limit = fn => new Promise((res, rej) => {
  const go = () => { jobs++; fn().then(res, rej).finally(() => { jobs--; waiting.shift()?.(); }); };
  jobs < 3 ? go() : waiting.push(go);
});
const proxyPath = f => path.join(CACHE, 'proxy', f.id + '.mp4');
const playable = f => (f.needsProxy && fs.existsSync(proxyPath(f))) ? proxyPath(f) : f.path;
const inflight = new Map();
async function frameJpg(f, t, out, width) {
  if (fs.existsSync(out)) return out;
  if (inflight.has(out)) return inflight.get(out);
  const pr = limit(async () => {
    const src = playable(f);
    const tmp = out + '.tmp.jpg';
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, t)), '-i', src, '-frames:v', '1',
      '-vf', `scale=${width}:-2`, '-q:v', '4', tmp]);
    if (fs.existsSync(tmp)) fs.renameSync(tmp, out);
    return out;
  }).finally(() => inflight.delete(out));
  inflight.set(out, pr); return pr;
}
const proxyState = { total: 0, done: 0, current: null };
let proxyRunning = false;
function queueProxies() {
  const all = [...FILES.values()].filter(f => f.needsProxy);
  proxyState.total = all.length; proxyState.done = all.filter(f => fs.existsSync(proxyPath(f))).length;
  if (proxyRunning) return; proxyRunning = true;
  (async () => {
    for (;;) {
      const f = [...FILES.values()].find(f => f.needsProxy && !fs.existsSync(proxyPath(f)) && !f.proxyFailed);
      if (!f) break;
      proxyState.current = f.id;
      const out = proxyPath(f), tmp = out + '.tmp.mp4';
      const r = await run('ffmpeg', ['-v', 'error', '-y', '-i', f.path,
        '-vf', "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', tmp]);
      if (r.code === 0 && fs.existsSync(tmp)) { fs.renameSync(tmp, out); proxyState.done++; }
      else { f.proxyFailed = true; try { fs.unlinkSync(tmp); } catch {} console.error('proxy KO', f.path, r.err.slice(0, 300)); }
    }
    proxyState.current = null; proxyRunning = false;
  })();
}

// ---------------------------------------------------------------- demandes
const DEM_INDEX = path.join(DEM, 'demandes.json');
const loadDem = () => { try { return JSON.parse(fs.readFileSync(DEM_INDEX, 'utf8')); } catch { return []; } };
const saveDem = list => fs.writeFileSync(DEM_INDEX, JSON.stringify(list, null, 2));
const tc = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); const r = s - m * 60; return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0').replace('.', ',')}`; };
function promptText(d) {
  const L = [];
  L.push(d.kind === 'motion' ? 'Demande de changement sur un motion (Médiathèque Vertika)' : 'Note sur un clip de grimpe (Médiathèque Vertika)');
  L.push('');
  L.push(`${d.kind === 'motion' ? 'Motion' : 'Clip'} : ${d.title}${d.versionLabel && d.kind === 'motion' ? ` (version ${d.versionLabel})` : ''}`);
  L.push(`Fichier : ${d.file}`);
  if (d.project) L.push(`Dossier du projet : ${d.project}`);
  if (d.t1 > d.t0) L.push(`Passage concerné : ${tc(d.t0)} → ${tc(d.t1)} (${(d.t1 - d.t0).toFixed(1).replace('.', ',')} s)`);
  else L.push(`Moment : ${tc(d.t0)}`);
  if (d.pins?.length) {
    L.push('Repères sur l\'image :');
    d.pins.forEach((p, i) => L.push(`  ${i + 1}. à ${tc(p.t)}, ${Math.round(p.x)} % depuis la gauche, ${Math.round(p.y)} % depuis le haut${p.note ? ' — ' + p.note : ''}`));
  }
  if (d.marks?.length) {
    L.push('Points et zones posés sur la barre de la vidéo (chacun est un endroit précis à changer) :');
    d.marks.forEach((m, i) => L.push(`  ${i + 1}. ${m.t1 != null ? `zone ${tc(m.t)} → ${tc(m.t1)} (${(m.t1 - m.t).toFixed(1).replace('.', ',')} s)` : `point à ${tc(m.t)}`}${m.rush ? ` (rush ${m.rush})` : ''} — ${m.note || '(pas de note : regarde ce moment et déduis le changement du reste de la demande)'}`));
  }
  if (d.types?.length) L.push(`Type : ${d.types.join(', ')}`);
  if (d.inserts?.length) {
    L.push(d.inserts.length > 1 ? 'Vidéos à intégrer :' : 'Vidéo à intégrer :');
    d.inserts.forEach((x, i) => {
      L.push(`  ${i + 1}. ${x.title} (${x.category})`);
      L.push(`     Fichier : ${x.path}`);
      L.push(`     ${x.t1 > x.t0 ? `Passage à prendre : ${tc(x.t0)} → ${tc(x.t1)} (${(x.t1 - x.t0).toFixed(1).replace('.', ',')} s)` : 'Passage à prendre : tout le clip'}`);
      if (x.note) L.push(`     Comment l'intégrer : ${x.note}`);
    });
  }
  if (d.rushChanges?.length) {
    L.push('');
    L.push(`Changements RUSH PAR RUSH (vidéo issue du montage ${d.montageReq} ; découpage dans montage.json du dossier) :`);
    d.rushChanges.forEach(x => {
      L.push(`  Rush ${x.n} : ${x.title}`);
      L.push(`     Fichier source : ${x.path}`);
      L.push(`     Dans cette vidéo : ${x.segs.length ? x.segs.map(s => `${tc(s[0])} → ${tc(s[1])}`).join(', ') : '(temps pas connus : repère le plan d\'après le fichier source)'}`);
      if (x.script) L.push(`     Ce que dit l'audio sur ce plan : « ${x.script.replace(/\s*\n\s*/g, ' ')} »`);
      if (x.change) L.push(`     Changement voulu : ${x.change}`);
      if (x.replace) L.push(`     Remplacer ce rush par : ${x.replace.title} — ${x.replace.path} — ${x.replace.t1 > x.replace.t0 ? `passage ${tc(x.replace.t0)} → ${tc(x.replace.t1)}` : 'tout le clip'}`);
    });
  }
  if (d.sfx?.length) {
    L.push('');
    L.push('Bruitages à ajouter (fichiers de la bibliothèque de bruitages de la médiathèque ; à mixer par-dessus le son existant, sans le couper) :');
    d.sfx.forEach((x, i) => {
      L.push(`  ${i + 1}. à ${tc(x.t)} — ${x.name} (${x.cat}), volume ${Math.round(x.vol * 100)} %${x.rush ? ` — sur le rush ${x.rush}` : ''}`);
      L.push(`     Fichier : ${x.path}`);
      if (x.note) L.push(`     Précision : ${x.note}`);
    });
  }
  if (d.gifs?.length) {
    L.push('');
    L.push('GIF à incruster par-dessus la vidéo (bibliothèque de GIF de la médiathèque ; en boucle pendant la durée indiquée, transparence gardée ; méthode : SKILL de la tâche « mediatheque-demandes ») :');
    d.gifs.forEach((x, i) => {
      L.push(`  ${i + 1}. de ${tc(x.t)} à ${tc(x.t + x.dur)} (${x.dur.toFixed(1).replace('.', ',')} s) — ${gifLine(x)}${x.rush ? ` — sur le rush ${x.rush}` : ''}`);
      L.push(`     Fichier : ${x.path}`);
      if (x.note) L.push(`     Précision : ${x.note}`);
    });
  }
  L.push('');
  L.push(d.kind === 'motion' ? (d.rushChanges?.length ? 'Sur toute la vidéo :' : 'Ce que je veux changer :') : 'Ma note :');
  L.push(d.text || (d.rushChanges?.length || d.sfx?.length || d.gifs?.length || d.marks?.length || d.pins?.length || d.inserts?.length ? '(rien de plus)' : '(rien écrit)'));
  L.push('');
  L.push('Prends en compte TOUT ce qui est au-dessus (points et zones, repères, rush par rush, bruitages, GIF, clips, texte) dans une seule nouvelle version.');
  L.push('');
  if (d.image) L.push(`Capture annotée : ${d.image}`);
  L.push(`Demande enregistrée : ${d.mdFile}`);
  return L.join('\n');
}

// audio de voix off déposé dans « Monter une vidéo » : d'abord dans demandes\_audio, puis déplacé dans le dossier de la demande
const AUD = path.join(DEM, '_audio');
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|mov|m4v|webm)$/i;
// id = "<hex>.<ext>" (fichier de _audio) ou "<id de demande>/voix-off.<ext>" (montage repris)
function audioFile(id) {
  if (/^[a-f0-9]{16}\.[a-z0-9]{2,5}$/i.test(id || '')) return path.join(AUD, id);
  const m = (id || '').match(/^([\w-]+)\/(voix-off\.[a-z0-9]{2,5})$/i);
  return m ? path.join(DEM, m[1], m[2]) : null;
}
async function audioDur(file) {
  const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Math.round((parseFloat(r.out) || 0) * 10) / 10;
}
// ------------------------------------------------------------------ bibliothèque de bruitages (dossier bruitages\<catégorie>\<nom>.wav|mp3…)
const SFX = path.join(APP, 'bruitages');
const SFX_MINE = 'Mes sons';
const SFX_EXT = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i;
const sfxDurs = new Map(); let SFXL = [];
const SFX_FAV = path.join(SFX, 'favoris.json');
// dossiers perso pour ranger les vidéos (virtuels : les fichiers ne bougent pas)
const DIRS = path.join(APP, 'dossiers.json');
const loadDirs = () => { try { return JSON.parse(fs.readFileSync(DIRS, 'utf8')); } catch { return { folders: [] }; } };
const loadFav = () => { try { return new Set(JSON.parse(fs.readFileSync(SFX_FAV, 'utf8'))); } catch { return new Set(); } };
async function sfxList() {
  const files = [];
  let cats = []; try { cats = fs.readdirSync(SFX, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
  for (const c of cats) for (const n of fs.readdirSync(path.join(SFX, c))) if (SFX_EXT.test(n)) files.push([c, n]);
  const out = [], fav = loadFav();
  for (let i = 0; i < files.length; i += 8) out.push(...await Promise.all(files.slice(i, i + 8).map(async ([c, n]) => {
    const file = path.join(SFX, c, n); const st = fs.statSync(file); const k = file + '|' + st.mtimeMs;
    if (!sfxDurs.has(k)) sfxDurs.set(k, await audioDur(file));
    return { id: sha('sfx:' + c + '/' + n), name: n.replace(/\.[^.]+$/, ''), cat: c, dur: sfxDurs.get(k), mine: c === SFX_MINE, fav: fav.has(sha('sfx:' + c + '/' + n)), path: file, added: st.mtimeMs };
  })));
  return SFXL = out;
}
const sfxById = async id => SFXL.find(x => x.id === id) || (await sfxList()).find(x => x.id === id);
// ------------------------------------------------------------------ bibliothèque de GIF (dossier gifs\<catégorie>\<nom>.gif)
// les images d'aperçu (cache\gif) sont faites UNE PAR UNE, en priorité basse, avec une pause entre chaque
const GIFS = path.join(APP, 'gifs');
const GIF_MINE = 'Mes GIF';
const GIF_FAV = path.join(GIFS, 'favoris.json');
const GIF_PREV = path.join(CACHE, 'gif'); fs.mkdirSync(GIF_PREV, { recursive: true });
const GIF_POS = ['haut gauche', 'haut centre', 'haut droite', 'centre gauche', 'centre', 'centre droite', 'bas gauche', 'bas centre', 'bas droite'];
let GIFL = [];
const loadGifFav = () => { try { return new Set(JSON.parse(fs.readFileSync(GIF_FAV, 'utf8'))); } catch { return new Set(); } };
function gifDims(file) {
  try { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(10); fs.readSync(fd, b, 0, 10, 0); fs.closeSync(fd); return b.toString('latin1', 0, 3) === 'GIF' ? [b.readUInt16LE(6), b.readUInt16LE(8)] : null; } catch { return null; }
}
function gifList() {
  const fav = loadGifFav(), out = [];
  let cats = []; try { cats = fs.readdirSync(GIFS, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch {}
  for (const c of cats) for (const n of fs.readdirSync(path.join(GIFS, c))) {
    if (!/\.gif$/i.test(n)) continue;
    const file = path.join(GIFS, c, n), st = fs.statSync(file), id = sha('gif:' + c + '/' + n), [w, h] = gifDims(file) || [0, 0];
    out.push({ id, name: n.replace(/\.[^.]+$/, ''), cat: c, w, h, size: st.size, mine: c === GIF_MINE, fav: fav.has(id), path: file, added: st.mtimeMs, v: Math.round(st.mtimeMs) % 1e6 });
  }
  return GIFL = out;
}
const gifById = id => GIFL.find(x => x.id === id) || gifList().find(x => x.id === id);
// file d'attente : une seule commande ffmpeg à la fois, en priorité basse ; ce que la page demande passe avant le préchauffage
const GQ = { hi: [], lo: [], busy: false };
function runLow(cmd, args) {
  return new Promise(res => {
    const p = spawn(cmd, args, { windowsHide: true });
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_LOW); } catch {}
    p.on('close', code => res(code)); p.on('error', () => res(-1));
  });
}
function gifQueue(out, make, hi) {
  if (fs.existsSync(out)) return;
  if (hi) { const k = GQ.lo.findIndex(t => t.out === out); if (k >= 0) GQ.hi.push(...GQ.lo.splice(k, 1)); else if (!GQ.hi.some(t => t.out === out)) GQ.hi.push({ out, make }); }
  else if (!GQ.hi.some(t => t.out === out) && !GQ.lo.some(t => t.out === out)) GQ.lo.push({ out, make });
  gifWork();
}
async function gifWork() {
  if (GQ.busy) return; GQ.busy = true;
  try {
    for (let t; (t = GQ.hi.shift() || GQ.lo.shift());) {
      if (fs.existsSync(t.out) || gifFailed.has(t.out)) continue;
      const tmp = t.out.replace(/(\.\w+)$/, `.${process.pid}.tmp$1`);
      await runLow('ffmpeg', ['-v', 'error', '-y', '-nostdin', '-threads', '1', '-filter_threads', '1', ...t.make(tmp)]);
      try { if (fs.statSync(tmp).size) fs.renameSync(tmp, t.out); } catch {}
      try { fs.unlinkSync(tmp); } catch {}
      if (!fs.existsSync(t.out)) gifFailed.add(t.out);
      await new Promise(r => setTimeout(r, 300)); // laisse respirer le PC entre deux images
    }
  } finally { GQ.busy = false; }
}
const gifFailed = new Set();
// image fixe (1re image, montrée tout de suite) et aperçu animé léger (montré seulement quand le GIF est à l'écran)
const gifStillOut = g => path.join(GIF_PREV, `${g.id}-${g.v}.png`);
const gifPrevOut = g => path.join(GIF_PREV, `${g.id}-${g.v}-l.gif`);
const gifStill = (g, hi) => gifQueue(gifStillOut(g), tmp => ['-i', g.path, '-frames:v', '1', '-vf', 'scale=200:200:force_original_aspect_ratio=decrease', tmp], hi);
const gifPreview = (g, hi) => gifQueue(gifPrevOut(g), tmp => ['-t', '5', '-i', g.path,
  '-vf', 'fps=10,scale=160:160:force_original_aspect_ratio=decrease:flags=bilinear,split[a][b];[a]palettegen=max_colors=64:reserve_transparent=1:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', tmp], hi);
// préchauffage doux au démarrage : toutes les images fixes, puis tous les aperçus animés ; les vieux aperçus sont effacés
function gifWarm() {
  const l = gifList(), keep = new Set(l.flatMap(g => [path.basename(gifStillOut(g)), path.basename(gifPrevOut(g))]));
  try { for (const f of fs.readdirSync(GIF_PREV)) if (!keep.has(f) && (!/\.tmp\./.test(f) || Date.now() - fs.statSync(path.join(GIF_PREV, f)).mtimeMs > 10 * 60e3)) fs.unlinkSync(path.join(GIF_PREV, f)); } catch {}
  l.forEach(g => gifStill(g)); l.forEach(g => gifPreview(g));
}
const gifPlace = x => ({ pos: GIF_POS.includes(x.pos) ? x.pos : 'centre', size: Math.min(100, Math.max(10, Math.round(+x.size || 40))), note: (x.note || '').trim().slice(0, 500) });
const gifLine = x => `${x.name} (${x.cat}) — position ${x.pos}, largeur ${x.size} % de l'image`;
// ---------------------------------------------------------------- lancer Claude sur une demande (bouton « Lancer Claude »)
// une session Claude Code en arrière-plan (claude --bg) traite la demande, en suivant la même méthode que la tâche « mediatheque-demandes »
const CLAUDE = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
const SKILL_DEM = path.join(os.homedir(), '.claude', 'scheduled-tasks', 'mediatheque-demandes', 'SKILL.md');
function runOut(args, ms = 20e3) {
  return new Promise(res => {
    let out = '', done = false;
    const p = spawn(CLAUDE, args, { cwd: MD, windowsHide: true });
    const end = code => { if (!done) { done = true; clearTimeout(t); res({ code, out }); } };
    const t = setTimeout(() => { try { p.kill(); } catch {} end(-2); }, ms);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('close', end); p.on('error', () => end(-1));
  });
}
let claudeAuth = { at: 0, ok: false };
async function claudeLoggedIn() {
  if (claudeAuth.ok && Date.now() - claudeAuth.at < 10 * 60e3) return true;
  if (!fs.existsSync(CLAUDE)) return false;
  const r = await runOut(['auth', 'status']);
  let ok = false; try { ok = !!JSON.parse(r.out.slice(r.out.indexOf('{'))).loggedIn; } catch {}
  claudeAuth = { at: Date.now(), ok }; return ok;
}
let claudeAgents = { at: 0, list: [] };
async function claudeSessions() {
  if (Date.now() - claudeAgents.at < 5e3) return claudeAgents.list;
  const r = await runOut(['agents', '--json', '--all']);
  let list = []; try { list = JSON.parse(r.out.slice(r.out.indexOf('['))); } catch {}
  return (claudeAgents = { at: Date.now(), list }).list;
}
const stripAnsi = s => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b[\]PX^_][^\x07\x1b]*(\x07|\x1b\\)/g, '').replace(/\r/g, '');
function claudeTask(d) {
  return [
    `Traite UNE demande de la Médiathèque Vertika : celle dont l'id est « ${d.id} »${d.kind === 'montage' ? ' (un montage à faire)' : ''}.`,
    `Brayan l'a lancée lui-même avec le bouton « Lancer Claude » de la médiathèque.`,
    `Méthode : lis d'abord en entier ${SKILL_DEM} et suis-le, avec deux différences :`,
    `- saute l'étape 1 (ne regarde pas les autres demandes) : traite seulement celle-ci, même si son statut est déjà « en cours » ;`,
    `- tout ce que Brayan n'a pas rempli dans la demande est laissé à ton choix : décide toi-même, sans poser de question.`,
    `Le détail de la demande : ${path.join(DEM, d.id, 'demande.md')} (et son entrée dans ${DEM_INDEX}).`,
    `Ménage le PC (Brayan peut jouer en même temps) : lance ffmpeg et les rendus en priorité basse (par ex. PowerShell : Start-Process -Priority BelowNormal, ou ffmpeg -threads 4), un seul gros calcul à la fois.`,
    `À la fin, mets bien la demande à « faite » avec la réponse et le fichier de sortie dans demandes.json : la médiathèque l'affiche toute seule.`,
  ].join('\n');
}
const STYLE_MONTAGE = path.join(APP, 'references', 'STYLE-MONTAGE.md');
function montagePrompt(d) {
  const L = ['Nouveau montage à faire (Médiathèque Vertika : « Monter une vidéo »)', ''];
  L.push(`Nom de la vidéo : ${d.title}`);
  L.push(`Dossier où l'enregistrer : ${d.outDir}`);
  L.push('  (crée ce dossier ; garde ce dossier de reel pour que la vidéo apparaisse toute seule dans la médiathèque)');
  L.push('');
  if (d.audio) {
    L.push(`Voix off : l'AUDIO FOURNI par Brayan, c'est la bande son de la vidéo (${d.audio.dur.toFixed(1).replace('.', ',')} s, fichier d'origine « ${d.audio.name} »)`);
    L.push(`  Fichier : ${d.audio.path}`);
    L.push('  Ne le remplace pas et ne le double pas par une voix de synthèse : cale les rushes dessus.');
  } else L.push('Voix off : pas d\'audio fourni, enregistre la voix off avec le texte écrit sous chaque rush.');
  L.push(`Style de montage : suis ${STYLE_MONTAGE} (d'après les 4 reels de référence)`);
  L.push('RÈGLE : tout ce que Brayan n\'a pas rempli est laissé à ton choix (passage du clip, texte à l\'écran, effets, bruitages, GIF, rythme).');
  L.push('  Ne bloque pas et ne demande pas : décide toi-même en suivant le style, pour que la vidéo soit la meilleure possible.');
  L.push('');
  L.push(`Rushes, dans l'ordre (${d.rushes.length}) :`);
  d.rushes.forEach((x, i) => {
    L.push(`  ${i + 1}. ${x.title} (${x.category})`);
    L.push(`     Fichier : ${x.path}`);
    L.push(`     ${x.t1 > x.t0 ? `Passage à prendre : ${tc(x.t0)} → ${tc(x.t1)} (${(x.t1 - x.t0).toFixed(1).replace('.', ',')} s)` : `Passage à prendre : libre, choisis le meilleur moment du clip (${(x.dur || 0).toFixed(1).replace('.', ',')} s en tout)`}`);
    L.push(`     ${d.audio ? 'Passage de l\'audio sur ce plan' : 'Voix off sur ce plan'} : ${x.script ? '« ' + x.script.replace(/\s*\n\s*/g, ' ') + ' »' : (d.audio ? '(pas précisé : répartis l\'audio au mieux)' : '(libre : voix ou non sur ce plan, à toi de voir)')}`);
    L.push(`     Consigne pour ce plan : ${x.consigne || '(libre : fais au mieux, textes, effets, bruitages et GIF à ton choix)'}`);
    (x.gifs || []).forEach(g => {
      L.push(`     GIF à incruster sur ce plan : ${gifLine(g)}, ${{ tout: 'pendant tout le plan', début: 'au début du plan', milieu: 'au milieu du plan', fin: 'à la fin du plan' }[g.when]} (≈ ${g.dur.toFixed(1).replace('.', ',')} s)${g.note ? ' — ' + g.note : ''}`);
      L.push(`        Fichier : ${g.path}`);
    });
  });
  L.push('');
  L.push(d.audio ? 'Texte de l\'audio, plan par plan (pour caler les coupes et écrire les sous-titres) :' : 'Voix off complète (les bouts de chaque plan, dans l\'ordre) :');
  L.push(d.script || '(pas écrit : transcris l\'audio pour les sous-titres)');
  L.push('');
  L.push('Consignes pour toute la vidéo :');
  L.push(d.consignes || '(libre : suis les règles habituelles du style et fais au mieux)');
  L.push('');
  L.push(`Demande enregistrée : ${d.mdFile}`);
  return L.join('\n');
}
function nextReelDir(title) {
  const root = path.join(SA, 'reels');
  let n = 0; try { for (const e of fs.readdirSync(root)) { const m = e.match(/^(\d+)-/); if (m) n = Math.max(n, +m[1]); } } catch {}
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40).replace(/^-+|-+$/g, '') || 'montage';
  return path.join(root, String(n + 1).padStart(2, '0') + '-' + slug);
}

// ---------------------------------------------------------------- HTTP
let lastPing = Date.now();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac' };
const json = (res, obj, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let b = ''; req.on('data', d => b += d); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
function sendFile(req, res, file, cache = 'no-cache') {
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); return res.end(); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      let start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : st.size - 1;
      if (!m[1] && m[2]) { start = st.size - +m[2]; end = st.size - 1; }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, { 'access-control-allow-origin': '*', 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${st.size}`, 'accept-ranges': 'bytes', 'cache-control': cache });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': cache });
      fs.createReadStream(file).pipe(res);
    }
  });
}
// vidéo sortie d'un « Monter une vidéo » : on retrouve sa demande de montage (dossier de sortie = dossier de la vidéo)
// et, si le montage l'a écrit, montage.json = { "<nom du mp4>": [ { "rush": 1, "start": 0.0, "end": 2.4 }, ... ] } (plans dans la vidéo finie)
const normP = x => path.resolve(x || '').toLowerCase();
function montageInfo(it, dem) {
  if (it.kind !== 'motion') return null;
  const vp = it.versions.map(v => normP(path.dirname(v.path)));
  const r = dem.find(d => d.kind === 'montage' && d.outDir && vp.includes(normP(d.outDir)));
  if (!r) return null;
  let plans = {};
  try { const j = JSON.parse(fs.readFileSync(path.join(r.outDir, 'montage.json'), 'utf8'));
    for (const v of it.versions) { const l = j[path.basename(v.path)]; if (Array.isArray(l)) plans[v.id] = l.map(x => ({ rush: +x.rush, start: +x.start || 0, end: +x.end || 0 })).filter(x => x.rush > 0 && x.end > x.start); } } catch {}
  return { reqId: r.id, rushes: r.rushes.map((x, i) => ({ n: i + 1, title: x.title, fileId: x.fileId, path: x.path, t0: x.t0, t1: x.t1, script: x.script || '', consigne: x.consigne || '' })), plans };
}
function publicCatalog() {
  const dem = loadDem();
  const strip = it => ({ ...it, montage: montageInfo(it, dem), versions: it.versions.map(v => ({ id: v.id, label: v.label, path: v.path, copies: v.copies, w: v.w, h: v.h, dur: v.dur, size: v.size, mtime: v.mtime, proxy: v.needsProxy ? fs.existsSync(proxyPath(v)) : true })) });
  return { ...CATALOG, motions: CATALOG.motions.map(strip), clips: CATALOG.clips.map(strip), proxy: proxyState };
}

const server = http.createServer(async (req, res) => {
  lastPing = Date.now();
  const u = new URL(req.url, 'http://x'); const p = decodeURIComponent(u.pathname);
  try {
    if (p === '/api/catalog') { if (scanning) await scanning; return json(res, publicCatalog()); }
    if (p === '/api/rescan' && req.method === 'POST') { scanning = scan().finally(() => scanning = null); await scanning; return json(res, publicCatalog()); }
    if (p === '/api/status') {
      // version de l'interface : change quand les fichiers de public/ sont modifiés → la fenêtre se recharge seule
      const ui = BOOT + '-' + ['index.html', 'app.js', 'app.css'].map(f => { try { return fs.statSync(path.join(PUB, f)).mtimeMs; } catch { return 0; } }).join('-');
      return json(res, { proxy: proxyState, sig: CATALOG.sig, ui });
    }
    if (p === '/api/ping') return json(res, { ok: true });
    let m;
    if ((m = p.match(/^\/media\/(\w+)$/))) { const f = FILES.get(m[1]); if (!f) { res.writeHead(404); return res.end(); } return sendFile(req, res, playable(f), 'no-cache'); }
    if ((m = p.match(/^\/thumb\/(\w+)\.jpg$/))) {
      const f = FILES.get(m[1]); if (!f) { res.writeHead(404); return res.end(); }
      const out = await frameJpg(f, (f.dur || 1) * 0.28, path.join(CACHE, 'thumb', f.id + '.jpg'), 420);
      return sendFile(req, res, out, 'max-age=86400');
    }
    if ((m = p.match(/^\/frame\/(\w+)\/(\d+)\.jpg$/))) {
      const f = FILES.get(m[1]); if (!f) { res.writeHead(404); return res.end(); }
      const n = 14, i = +m[2];
      const out = await frameJpg(f, (f.dur || 1) * (i + 0.5) / n, path.join(CACHE, 'frame', `${f.id}-${i}.jpg`), 160);
      return sendFile(req, res, out, 'max-age=86400');
    }
    if (p === '/api/reveal' && req.method === 'POST') {
      const b = await body(req); const target = b.path || FILES.get(b.fileId)?.path;
      if (target && fs.existsSync(target)) spawn('explorer.exe', ['/select,', target], { detached: true, windowsHide: false }).unref();
      return json(res, { ok: !!target });
    }
    if (p === '/api/save' && req.method === 'POST') {
      const b = await body(req); const f = FILES.get(b.fileId);
      if (!f) return json(res, { error: 'fichier inconnu' }, 400);
      const name = (b.name || path.basename(f.path)).replace(/[<>:"/\\|?*]+/g, ' ').trim();
      const r = await new Promise(ok => {
        const ps = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(APP, 'save-dialog.ps1')],
          { env: { ...process.env, MEDIA_NAME: name }, windowsHide: true });
        let out = ''; ps.stdout.on('data', d => out += d); ps.on('close', () => ok(out.trim())); ps.on('error', () => ok(''));
      });
      if (!r) return json(res, { cancelled: true });
      if (path.resolve(r) !== path.resolve(f.path)) await fsp.copyFile(f.path, r);
      return json(res, { ok: true, path: r });
    }
    if (p === '/api/open' && req.method === 'POST') {
      const b = await body(req); const f = FILES.get(b.fileId);
      if (f) spawn('cmd.exe', ['/c', 'start', '', f.path], { detached: true, windowsHide: true }).unref();
      return json(res, { ok: !!f });
    }
    if (p === '/api/requests' && req.method === 'GET') return json(res, loadDem());
    if (p === '/api/requests' && req.method === 'POST') {
      const b = await body(req); const f = FILES.get(b.fileId);
      if (!f) return json(res, { error: 'fichier inconnu' }, 400);
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}h${pad(now.getMinutes())}`;
      const slug = (b.title || 'demande').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40).replace(/-+$/, '');
      const id = stamp + '-' + slug + '-' + crypto.randomBytes(2).toString('hex');
      const dir = path.join(DEM, id); fs.mkdirSync(dir, { recursive: true });
      let image = null;
      if (b.png?.startsWith('data:image/png;base64,')) { image = path.join(dir, 'capture.png'); fs.writeFileSync(image, Buffer.from(b.png.split(',')[1], 'base64')); }
      const d = {
        id, created: now.toISOString(), status: 'à faire', kind: b.kind, itemId: b.itemId, fileId: b.fileId,
        title: b.title, versionLabel: b.versionLabel, file: f.path, project: b.project || null,
        t0: +b.t0 || 0, t1: +b.t1 || 0, pins: b.pins || [], types: b.types || [],
        marks: (Array.isArray(b.marks) ? b.marks : []).map(m => ({ t: Math.max(0, +m.t || 0), t1: m.t1 != null && +m.t1 > +m.t ? +m.t1 : null, note: String(m.note || '').trim().slice(0, 2000), rush: +m.rush || null })).sort((a, b2) => a.t - b2.t),
        inserts: (b.inserts || []).filter(x => FILES.get(x.fileId)).map(x => ({ itemId: x.itemId, fileId: x.fileId, title: x.title, category: x.category, path: FILES.get(x.fileId).path, t0: +x.t0 || 0, t1: +x.t1 || 0, note: (x.note || '').trim() })), text: (b.text || '').trim(),
        image, mdFile: path.join(dir, 'demande.md'),
      };
      if (Array.isArray(b.rushChanges) && b.rushChanges.length) {
        d.montageReq = b.montageReq || null;
        d.rushChanges = b.rushChanges.map(x => {
          const rp = x.replace && FILES.get(x.replace.fileId);
          return { n: +x.n, title: x.title, path: x.path, fileId: x.fileId, script: (x.script || '').trim(), segs: (x.segs || []).map(s => [+s[0], +s[1]]),
            change: (x.change || '').trim(), replace: rp ? { fileId: x.replace.fileId, title: x.replace.title, path: rp.path, t0: +x.replace.t0 || 0, t1: +x.replace.t1 || 0 } : null };
        }).filter(x => x.change || x.replace);
      }
      if (Array.isArray(b.sfx) && b.sfx.length) {
        d.sfx = [];
        for (const x of b.sfx) { const s = await sfxById(x.id); if (s) d.sfx.push({ id: s.id, name: s.name, cat: s.cat, path: s.path, t: Math.max(0, +x.t || 0), vol: Math.min(2, Math.max(0.05, +x.vol || 1)), note: (x.note || '').trim(), rush: +x.rush || null }); }
        d.sfx.sort((a, b2) => a.t - b2.t);
      }
      if (Array.isArray(b.gifs) && b.gifs.length) {
        d.gifs = b.gifs.map(x => { const g = gifById(x.id); return g && { id: g.id, name: g.name, cat: g.cat, path: g.path, t: Math.max(0, +x.t || 0), dur: Math.min(30, Math.max(0.3, +x.dur || 2)), ...gifPlace(x), rush: +x.rush || null }; }).filter(Boolean).sort((a, b2) => a.t - b2.t);
      }
      d.prompt = promptText(d);
      fs.writeFileSync(d.mdFile, d.prompt + '\n');
      const list = loadDem(); list.unshift(d); saveDem(list);
      return json(res, d);
    }
    if (p === '/api/clips' && req.method === 'POST') {
      const raw = (u.searchParams.get('name') || 'clip').slice(0, 150);
      const ext = path.extname(raw).toLowerCase();
      if (!VIDEO.test(raw)) return json(res, { error: 'format non reconnu (mp4, mov, m4v, webm)' }, 400);
      fs.mkdirSync(CLIPS_MINE, { recursive: true });
      const base = path.basename(raw, path.extname(raw)).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim() || 'clip';
      let file = path.join(CLIPS_MINE, base + ext); for (let k = 2; fs.existsSync(file); k++) file = path.join(CLIPS_MINE, `${base} (${k})${ext}`);
      const part = file + '.envoi';
      let size = 0, tooBig = false;
      await new Promise((ok, ko) => { const w = fs.createWriteStream(part); req.on('data', d => { size += d.length; if (size > 4e9 && !tooBig) { tooBig = true; req.unpipe(w); w.end(); } }); req.on('aborted', () => { w.end(); }); req.pipe(w); w.on('finish', ok); w.on('error', ko); });
      if (tooBig) { fs.rmSync(part, { force: true }); return json(res, { error: 'vidéo trop lourde (4 Go max)' }, 400); }
      const info = await probe(part, fs.statSync(part));
      if (!info.w || !info.dur) { fs.rmSync(part, { force: true }); return json(res, { error: 'pas de vidéo lisible dans ce fichier' }, 400); }
      fs.renameSync(part, file);
      if (scanning) await scanning.catch(() => {});
      scanning = scan().catch(e => console.error('scan', e)).finally(() => scanning = null); await scanning;
      const c = CATALOG.clips.find(x => x.versions[0].path === file);
      return json(res, { ok: true, id: c?.id, title: c?.title });
    }
    if ((m = p.match(/^\/api\/clips\/(\w+)$/)) && req.method === 'DELETE') {
      const c = CATALOG.clips.find(x => x.id === m[1]);
      if (!c || !c.mine) return json(res, { error: 'seuls les clips que tu as ajoutés peuvent être supprimés' }, 400);
      fs.rmSync(c.versions[0].path, { force: true });
      if (scanning) await scanning.catch(() => {});
      scanning = scan().catch(e => console.error('scan', e)).finally(() => scanning = null); await scanning;
      return json(res, { ok: true });
    }
    if (p === '/api/dossiers' && req.method === 'GET') return json(res, loadDirs());
    if (p === '/api/dossiers' && req.method === 'PUT') {
      const b = await body(req); const ids = new Set();
      const folders = (Array.isArray(b.folders) ? b.folders : []).slice(0, 2000).filter(f => f && /^\w{1,24}$/.test(f.id) && !ids.has(f.id) && ids.add(f.id))
        .map(f => ({ id: f.id, name: String(f.name || 'Dossier').slice(0, 80), parent: typeof f.parent === 'string' ? f.parent : null, view: f.view === 'clips' ? 'clips' : 'motions',
          items: [...new Set((Array.isArray(f.items) ? f.items : []).filter(x => typeof x === 'string' && /^\w{1,40}$/.test(x)))] }));
      folders.forEach(f => { if (f.parent && !ids.has(f.parent)) f.parent = null; });
      fs.writeFileSync(DIRS + '.tmp', JSON.stringify({ folders }, null, 1)); fs.renameSync(DIRS + '.tmp', DIRS);
      return json(res, { folders });
    }
    if (p === '/api/gifs' && req.method === 'GET') return json(res, gifList());
    if ((m = p.match(/^\/gif\/(\w+)$/))) { const g = gifById(m[1]); return g ? sendFile(req, res, g.path, 'max-age=3600') : (res.writeHead(404), res.end()); }
    if ((m = p.match(/^\/gif\/(\w+)\/(apercu|image)$/))) {
      const g = gifById(m[1]); if (!g) { res.writeHead(404); return res.end(); }
      // prête → envoyée ; sinon elle passe en tête de file et on répond tout de suite (la page réessaie), pour ne jamais bloquer le navigateur
      const anim = m[2] === 'apercu', out = anim ? gifPrevOut(g) : gifStillOut(g);
      if (fs.existsSync(out)) return sendFile(req, res, out, 'max-age=86400');
      if (gifFailed.has(out)) return sendFile(req, res, g.path, 'max-age=3600');
      (anim ? gifPreview : gifStill)(g, true); res.writeHead(503, { 'retry-after': '2', 'cache-control': 'no-store' }); return res.end();
    }
    if (p === '/api/gifs' && req.method === 'POST') {
      const raw = (u.searchParams.get('name') || 'gif').slice(0, 120);
      if (!/\.gif$/i.test(raw)) return json(res, { error: 'seuls les fichiers .gif sont acceptés' }, 400);
      const dir = path.join(GIFS, GIF_MINE); fs.mkdirSync(dir, { recursive: true });
      const base = path.basename(raw, path.extname(raw)).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim() || 'gif';
      let file = path.join(dir, base + '.gif'); for (let k = 2; fs.existsSync(file); k++) file = path.join(dir, `${base} (${k}).gif`);
      let size = 0, tooBig = false;
      await new Promise((ok, ko) => { const w = fs.createWriteStream(file); req.on('data', d => { size += d.length; if (size > 60e6 && !tooBig) { tooBig = true; req.unpipe(w); w.end(); } }); req.pipe(w); w.on('finish', ok); w.on('error', ko); });
      if (tooBig) { fs.rmSync(file, { force: true }); return json(res, { error: 'GIF trop lourd (60 Mo max)' }, 400); }
      if (!gifDims(file)) { fs.rmSync(file, { force: true }); return json(res, { error: 'ce fichier n\'est pas un vrai GIF' }, 400); }
      return json(res, gifList().find(x => x.path === file));
    }
    if ((m = p.match(/^\/api\/gifs\/(\w+)\/fav$/)) && req.method === 'POST') {
      const b = await body(req); const fav = loadGifFav();
      if (b.fav) fav.add(m[1]); else fav.delete(m[1]);
      fs.mkdirSync(GIFS, { recursive: true }); fs.writeFileSync(GIF_FAV, JSON.stringify([...fav], null, 1));
      GIFL.forEach(x => { if (x.id === m[1]) x.fav = !!b.fav; }); return json(res, { ok: true, fav: !!b.fav });
    }
    if ((m = p.match(/^\/api\/gifs\/(\w+)$/)) && req.method === 'DELETE') {
      const g = gifById(m[1]); if (!g || !g.mine) return json(res, { error: 'seuls tes propres GIF peuvent être supprimés' }, 400);
      fs.rmSync(g.path, { force: true }); gifList(); return json(res, { ok: true });
    }
    if (p === '/api/sfx' && req.method === 'GET') return json(res, await sfxList());
    if ((m = p.match(/^\/sfx\/(\w+)$/))) { const s = await sfxById(m[1]); return s ? sendFile(req, res, s.path, 'max-age=3600') : (res.writeHead(404), res.end()); }
    if (p === '/api/sfx' && req.method === 'POST') {
      const raw = (u.searchParams.get('name') || 'son').slice(0, 120);
      const ext = (path.extname(raw).toLowerCase().match(SFX_EXT) || [])[0];
      if (!ext) return json(res, { error: 'format non reconnu (mp3, wav, m4a, aac, ogg, flac)' }, 400);
      const dir = path.join(SFX, SFX_MINE); fs.mkdirSync(dir, { recursive: true });
      const base = path.basename(raw, path.extname(raw)).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim() || 'son';
      let file = path.join(dir, base + ext); for (let k = 2; fs.existsSync(file); k++) file = path.join(dir, `${base} (${k})${ext}`);
      let size = 0, tooBig = false;
      await new Promise((ok, ko) => { const w = fs.createWriteStream(file); req.on('data', d => { size += d.length; if (size > 50e6 && !tooBig) { tooBig = true; req.unpipe(w); w.end(); } }); req.pipe(w); w.on('finish', ok); w.on('error', ko); });
      if (tooBig) { fs.rmSync(file, { force: true }); return json(res, { error: 'son trop lourd (50 Mo max)' }, 400); }
      if (!(await audioDur(file))) { fs.rmSync(file, { force: true }); return json(res, { error: 'pas de son lisible dans ce fichier' }, 400); }
      const l = await sfxList(); return json(res, l.find(x => x.path === file));
    }
    if ((m = p.match(/^\/api\/sfx\/(\w+)\/fav$/)) && req.method === 'POST') {
      const b = await body(req); const fav = loadFav();
      if (b.fav) fav.add(m[1]); else fav.delete(m[1]);
      fs.mkdirSync(SFX, { recursive: true }); fs.writeFileSync(SFX_FAV, JSON.stringify([...fav], null, 1));
      SFXL.forEach(x => { if (x.id === m[1]) x.fav = !!b.fav; }); return json(res, { ok: true, fav: !!b.fav });
    }
    if ((m = p.match(/^\/api\/sfx\/(\w+)$/)) && req.method === 'DELETE') {
      const s = await sfxById(m[1]); if (!s || !s.mine) return json(res, { error: 'seuls tes propres sons peuvent être supprimés' }, 400);
      fs.rmSync(s.path, { force: true }); await sfxList(); return json(res, { ok: true });
    }
    if (p === '/api/montage-audio' && req.method === 'POST') {
      const name = (u.searchParams.get('name') || 'audio').slice(0, 120);
      const ext = (path.extname(name).toLowerCase().match(AUDIO_EXT) || [])[0];
      if (!ext) return json(res, { error: 'format non reconnu (mp3, m4a, wav, aac, ogg, flac, ou une vidéo mp4/mov)' }, 400);
      fs.mkdirSync(AUD, { recursive: true });
      const id = crypto.randomBytes(8).toString('hex') + ext; const file = path.join(AUD, id);
      let size = 0, tooBig = false;
      await new Promise((ok, ko) => { const w = fs.createWriteStream(file); req.on('data', d => { size += d.length; if (size > 500e6 && !tooBig) { tooBig = true; req.unpipe(w); w.end(); } }); req.pipe(w); w.on('finish', ok); w.on('error', ko); });
      if (tooBig) { fs.rmSync(file, { force: true }); return json(res, { error: 'fichier trop lourd (500 Mo max)' }, 400); }
      const dur = await audioDur(file);
      if (!dur) { fs.rmSync(file, { force: true }); return json(res, { error: 'pas de son lisible dans ce fichier' }, 400); }
      return json(res, { id, name, dur });
    }
    if ((m = p.match(/^\/audio\/(.+)$/))) { const f = audioFile(m[1]); return f ? sendFile(req, res, f) : (res.writeHead(404), res.end()); }
    if (p === '/api/montage' && req.method === 'POST') {
      const b = await body(req);
      const rushes = (b.rushes || []).filter(x => FILES.get(x.fileId)).map(x => ({ itemId: x.itemId, fileId: x.fileId, title: x.title, category: x.category, path: FILES.get(x.fileId).path, dur: FILES.get(x.fileId).dur, t0: +x.t0 || 0, t1: +x.t1 || 0, script: (x.script || '').trim(), consigne: (x.consigne || x.note || '').trim(),
        gifs: (Array.isArray(x.gifs) ? x.gifs : []).map(y => { const g = gifById(y.id); return g && { id: g.id, name: g.name, cat: g.cat, path: g.path, when: ['début', 'milieu', 'fin', 'tout'].includes(y.when) ? y.when : 'début', dur: Math.min(30, Math.max(0.3, +y.dur || 2)), ...gifPlace(y) }; }).filter(Boolean) }));
      if (!rushes.length) return json(res, { error: 'aucun rush trouvé dans la médiathèque' }, 400);
      b.script = rushes.map(x => x.script).filter(Boolean).join('\n');
      const aSrc = b.audio && audioFile(b.audio.id);
      if (b.audio && !(aSrc && fs.existsSync(aSrc))) return json(res, { error: 'l\'audio n\'est plus là : redépose-le' }, 400);
      if (!b.script && !aSrc) return json(res, { error: 'dépose ton audio de voix off (ou écris la voix off sous au moins un rush)' }, 400);
      const now = new Date(); const pad = n => String(n).padStart(2, '0');
      const title = (b.title || '').trim() || (b.script.trim().split(/[.!?\n]/)[0] || (b.audio && b.audio.name.replace(/\.[^.]+$/, '')) || 'Montage').slice(0, 60).trim() || 'Montage';
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}h${pad(now.getMinutes())}`;
      const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40).replace(/^-+|-+$/g, '');
      const id = stamp + '-montage-' + slug + '-' + crypto.randomBytes(2).toString('hex');
      const dir = path.join(DEM, id); fs.mkdirSync(dir, { recursive: true });
      let audio = null;
      if (aSrc) {
        const ext = path.extname(aSrc).toLowerCase(); const dest = path.join(dir, 'voix-off' + ext);
        if (aSrc.startsWith(AUD)) fs.renameSync(aSrc, dest); else fs.copyFileSync(aSrc, dest);
        audio = { id: id + '/voix-off' + ext, name: (b.audio.name || 'audio' + ext).slice(0, 120), dur: await audioDur(dest), path: dest };
      }
      const d = { id, created: now.toISOString(), status: 'à faire', kind: 'montage', title, rushes, audio, script: b.script.trim(), consignes: (b.consignes || '').trim(),
        outDir: nextReelDir(title), t0: 0, t1: 0, image: null, mdFile: path.join(dir, 'demande.md') };
      d.prompt = montagePrompt(d);
      fs.writeFileSync(d.mdFile, d.prompt + '\n');
      const list = loadDem(); list.unshift(d); saveDem(list);
      return json(res, d);
    }
    if (p === '/api/claude' && req.method === 'GET') {
      const ok = await claudeLoggedIn(), ss = ok ? await claudeSessions() : [];
      const ids = new Set(loadDem().map(d => d.claude?.id).filter(Boolean));
      return json(res, { installed: fs.existsSync(CLAUDE), loggedIn: ok, sessions: ss.filter(x => ids.has(x.id)).map(x => ({ id: x.id, status: x.status, state: x.state })) });
    }
    if (p === '/api/claude/login' && req.method === 'POST') {
      // ouvre une fenêtre de connexion : Brayan se connecte lui-même dans son navigateur
      spawn('cmd.exe', ['/c', 'start', '"Connexion Claude"', 'cmd', '/k', `"${CLAUDE}" auth login`], { cwd: MD, detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
      claudeAuth = { at: 0, ok: false };
      return json(res, { ok: true });
    }
    if ((m = p.match(/^\/api\/requests\/([\w-]+)\/claude$/)) && req.method === 'POST') {
      const list = loadDem(); const i = list.findIndex(x => x.id === m[1]);
      if (i < 0) return json(res, { error: 'demande introuvable' }, 404);
      if (!fs.existsSync(CLAUDE)) return json(res, { error: 'Claude Code n\'est pas installé sur ce PC' }, 400);
      if (!(await claudeLoggedIn())) return json(res, { error: 'login' }, 409);
      const d = list[i];
      if (d.claude?.id && (await claudeSessions()).some(x => x.id === d.claude.id && x.state !== 'done' && x.status !== 'exited')) return json(res, { error: 'Claude travaille déjà sur cette demande' }, 409);
      const name = `Médiathèque · ${(d.kind === 'montage' ? 'montage ' : '') + (d.title || d.id)}`.slice(0, 80);
      const r = await runOut(['--bg', '-n', name, '--permission-mode', 'auto', '--add-dir', DESK, claudeTask(d)], 60e3);
      const id = (stripAnsi(r.out).match(/backgrounded\s*·\s*(\w+)/) || [])[1];
      if (!id) return json(res, { error: 'Claude n\'a pas pu démarrer : ' + stripAnsi(r.out).trim().slice(-300) }, 500);
      const l2 = loadDem(), k = l2.findIndex(x => x.id === d.id);
      if (k >= 0) { l2[k].claude = { id, name, at: new Date().toISOString() }; if (l2[k].status !== 'faite') l2[k].status = 'en cours'; else { l2[k].status = 'en cours'; delete l2[k].reponse; delete l2[k].sortie; } saveDem(l2); }
      claudeAgents.at = 0;
      return json(res, l2[k] || d);
    }
    if ((m = p.match(/^\/api\/requests\/([\w-]+)\/claude\/log$/))) {
      const d = loadDem().find(x => x.id === m[1]);
      if (!d?.claude?.id) return json(res, { error: 'pas de session Claude' }, 404);
      const r = await runOut(['logs', d.claude.id]);
      const lines = stripAnsi(r.out).split('\n').map(x => x.replace(/\s+$/, '')).filter(x => x && !/^[─━\s]+$/.test(x));
      return json(res, { text: lines.slice(-80).join('\n') });
    }
    if ((m = p.match(/^\/api\/requests\/([\w-]+)$/))) {
      const list = loadDem(); const i = list.findIndex(x => x.id === m[1]);
      if (i < 0) return json(res, { error: 'introuvable' }, 404);
      if (req.method === 'PATCH') { const b = await body(req); if (b.status) list[i].status = b.status; saveDem(list); return json(res, list[i]); }
      if (req.method === 'DELETE') { const [d] = list.splice(i, 1); saveDem(list); try { fs.rmSync(path.join(DEM, d.id), { recursive: true, force: true }); } catch {} return json(res, { ok: true }); }
    }
    if ((m = p.match(/^\/demandes\/([\w-]+)\/capture\.png$/))) return sendFile(req, res, path.join(DEM, m[1], 'capture.png'));
    // fichiers statiques
    const file = path.normalize(path.join(PUB, p === '/' ? 'index.html' : p));
    if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    return sendFile(req, res, file);
  } catch (e) { console.error(e); if (!res.headersSent) json(res, { error: String(e) }, 500); }
});

// relance : le nouveau serveur attend que l'ancien libère le port
let portTries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && process.env.MEDIA_RESTART && portTries++ < 40) return setTimeout(() => server.listen(PORT, '127.0.0.1'), 250);
  if (e.code === 'EADDRINUSE') { console.log('Déjà lancé.'); process.exit(0); }
  throw e;
});
// quand server.mjs change (et qu'il est valide), le serveur se relance tout seul : plus besoin de le tuer à la main
const SELF = fileURLToPath(import.meta.url);
let selfMtime = fs.statSync(SELF).mtimeMs, restarting = false;
setInterval(() => {
  if (restarting || proxyRunning) return;
  let m; try { m = fs.statSync(SELF).mtimeMs; } catch { return; }
  if (m === selfMtime) return;
  selfMtime = m;
  const chk = spawn(process.execPath, ['--check', SELF], { stdio: 'ignore' });
  chk.on('exit', code => {
    if (code !== 0) return console.error('server.mjs invalide : pas de relance');
    restarting = true;
    const child = spawn(process.execPath, [SELF], { cwd: APP, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, MEDIA_RESTART: '1' } });
    child.unref();
    server.close(); setTimeout(() => process.exit(0), 300);
  });
}, 3e3);
server.listen(PORT, '127.0.0.1', async () => {
  console.log(`Médiathèque prête : http://localhost:${PORT}`);
  scanning = scan().catch(e => console.error('scan', e)).finally(() => scanning = null);
  if (!process.env.MEDIA_NOWARM) setTimeout(gifWarm, 20e3);
});
// rescanne les dossiers toutes les 30 s : les nouveaux rendus et nouvelles versions apparaissent seuls
setInterval(() => { if (!scanning) scanning = scan().catch(e => console.error('scan', e)).finally(() => scanning = null); }, 30e3);
// s'arrête tout seul après 20 min sans fenêtre ouverte (la page envoie un ping chaque minute), sauf conversion en cours
setInterval(() => { if (Date.now() - lastPing > 20 * 60e3 && !proxyRunning) process.exit(0); }, 60e3);
