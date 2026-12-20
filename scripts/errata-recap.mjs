// Récapitulatif des signalements d'erreurs (collection Firestore « errata »).
// Utilisé par la tâche planifiée du mercredi. Lecture seule.
//
//   PK_ROBOT_PASSWORD=… node scripts/errata-recap.mjs [--jours 7] [--tout] [--json]
//
// Se connecte avec le compte robot-errata@posologik.fr (lecture seule, voir
// firestore.rules > isErrataReader), lit tous les signalements et les relie aux
// questions de questions.json / flash.json pour afficher la bonne réponse et la source.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const API_KEY = 'AIzaSyDTsbMjc21PGgIom4JaeIPuWP4ez8XrHlI'; // clé web publique (déjà dans js/firebase.js)
const PROJECT = 'posologik-49cea';
const EMAIL = process.env.PK_ROBOT_EMAIL || 'robot-errata@posologik.fr';
const PASSWORD = process.env.PK_ROBOT_PASSWORD || process.env.PK_ROBOT_PASSEWORD; // les deux orthographes

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] || true) : null; };
const jours = Number(opt('--jours') || 7);
const tout = args.includes('--tout');
const asJson = args.includes('--json');

if (!PASSWORD) {
  console.error('PK_ROBOT_PASSWORD manquant : ajoutez-le dans les variables de l’environnement cloud.');
  process.exit(2);
}

async function signIn() {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST', headers: {'Content-Type': 'application/json', Referer: 'https://posologik.fr/'}, // clé API restreinte à posologik.fr
    body: JSON.stringify({email: EMAIL, password: PASSWORD, returnSecureToken: true}),
  });
  const j = await r.json();
  if (!r.ok) throw Error('Connexion du compte robot refusée : ' + (j.error && j.error.message));
  return j.idToken;
}

// Décodage du format REST de Firestore
function val(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) return obj(v.mapValue.fields || {});
  return null;
}
const obj = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

async function listAll(token, col) {
  const out = []; let page = '';
  do {
    const u = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${col}?pageSize=300` + (page ? '&pageToken=' + encodeURIComponent(page) : '');
    const r = await fetch(u, {headers: {Authorization: 'Bearer ' + token}});
    const j = await r.json();
    if (!r.ok) throw Error(`Lecture de « ${col} » refusée : ` + (j.error && j.error.message) + ' (règles Firestore déployées ?)');
    (j.documents || []).forEach(d => out.push({id: d.name.split('/').pop(), ...obj(d.fields || {})}));
    page = j.nextPageToken || '';
  } while (page);
  return out;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch { return null; } };
const bank = {};
((readJson('questions.json') || {}).questions || []).forEach(q => { bank[q.id] = q; });
((readJson('flash.json') || {}).items || []).forEach(q => { bank[q.id] = q; });

const token = await signIn();
const docs = await listAll(token, 'errata');
const since = new Date(Date.now() - jours * 864e5).toISOString();
const items = [];
for (const d of docs) for (const it of d.items || []) {
  if (!it || !it.qid) continue;
  if (!tout && String(it.t) < since) continue;
  const q = bank[it.qid];
  items.push({
    date: String(it.t || '').slice(0, 10), t: it.t, qid: it.qid,
    membre: it.ps || ('membre ' + d.id.slice(0, 6)), uid: d.id,
    remarque: it.note || '', question: (q && q.q) || it.q || '',
    bonneReponse: q && Array.isArray(q.o) ? q.o[0] : (q && q.yn ? (q.ans ? 'Oui' : 'Non') : ''),
    source: q ? [q.s, q.u].filter(Boolean).join(' · ') : '',
    dansLaBanque: !!q,
  });
}
items.sort((a, b) => String(a.t).localeCompare(String(b.t)));

if (asJson) { console.log(JSON.stringify({depuis: tout ? null : since, total: items.length, membres: docs.length, items}, null, 2)); process.exit(0); }

const parQ = {};
items.forEach(i => { (parQ[i.qid] = parQ[i.qid] || []).push(i); });
console.log(`# Signalements d'erreurs ${tout ? '(tous)' : `des ${jours} derniers jours`}\n`);
console.log(`${items.length} signalement(s) sur ${Object.keys(parQ).length} question(s), ${docs.length} membre(s) ayant déjà signalé.\n`);
for (const [qid, l] of Object.entries(parQ)) {
  const q = l[0];
  console.log(`## ${qid}${q.dansLaBanque ? '' : ' (plus dans la banque)'}\n`);
  console.log(`- Question : ${q.question}`);
  if (q.bonneReponse) console.log(`- Réponse actuelle : ${q.bonneReponse}`);
  if (q.source) console.log(`- Source : ${q.source}`);
  l.forEach(i => console.log(`- ${i.date}, ${i.membre} : « ${i.remarque || '(sans commentaire)'} »`));
  console.log('');
}
