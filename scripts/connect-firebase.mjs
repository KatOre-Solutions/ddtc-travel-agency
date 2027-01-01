// Copies a Firebase service account key into .env.local and checks the connection.
// Usage: node scripts/connect-firebase.mjs path/to/key.json
// The key itself is never printed.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const [keyPath, envPath = '.env.local'] = process.argv.slice(2);
function stop(message) { console.error(message); process.exit(1); }
if (!keyPath) stop('Add the path to the key file you downloaded from Firebase.');
let key;
try { key = JSON.parse(readFileSync(keyPath, 'utf8')); } catch { stop('That file could not be read as a Firebase key. Check the path and try again.'); }
if (key.type !== 'service_account' || !key.project_id || !key.client_email || !key.private_key) stop('That is not a service account key file.');

const values = { FIREBASE_PROJECT_ID: key.project_id, FIREBASE_CLIENT_EMAIL: key.client_email, FIREBASE_PRIVATE_KEY: key.private_key.replace(/\n/g, '\\n') };
const kept = (existsSync(envPath) ? readFileSync(envPath, 'utf8') : '').split(/\r?\n/).filter((line) => !/^\s*FIREBASE_(PROJECT_ID|CLIENT_EMAIL|PRIVATE_KEY)\s*=/.test(line));
while (kept.at(-1) === '') kept.pop();
writeFileSync(envPath, `${[...kept, ...Object.entries(values).map(([name, value]) => `${name}="${value}"`)].join('\n')}\n`, { mode: 0o600 });
chmodSync(envPath, 0o600);
console.log(`Saved the settings for Firebase project "${key.project_id}" in ${envPath}.`);

const timer = setTimeout(() => stop('The settings are saved, but Firestore did not answer within 20 seconds. Check your connection and that the database exists.'), 20000);
try {
  await getFirestore(initializeApp({ credential: cert({ projectId: key.project_id, clientEmail: key.client_email, privateKey: key.private_key }) })).collection('reviews').limit(1).get();
  clearTimeout(timer);
  console.log('Connected: Firestore answered.');
  process.exit(0);
} catch (error) { stop(`The settings are saved, but Firestore refused the connection (${error.code ?? 'unknown'}). Check that the Firestore database has been created in this project.`); }
