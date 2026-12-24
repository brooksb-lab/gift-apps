// Writes config.js for the deploy. The Maps key comes from the MAPS_KEY secret and the
// Firebase web config from the FIREBASE_CONFIG secret (JSON), in GitHub Actions or env
// for local dev. Never committed: config.js is in .gitignore.
const key = (process.env.MAPS_KEY || '').trim();
let firebase = null;
try { if (process.env.FIREBASE_CONFIG) firebase = JSON.parse(process.env.FIREBASE_CONFIG); } catch(e){ console.error('FIREBASE_CONFIG is not valid JSON; cloud backup stays off'); }
if (firebase){
  const keep = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'emulator'];
  firebase = Object.fromEntries(keep.filter(k => firebase[k]).map(k => [k, firebase[k]]));
}
// A short build label for the Backup screen, so Brooks can tell which build a phone has.
const sha = (process.env.GITHUB_SHA || '').slice(0, 7);
const version = new Date().toISOString().slice(5, 10).replace('-', '.') + (sha ? ' · ' + sha : ' · local');
// The AI console's relay (worker/). Not a secret: it holds the Anthropic key itself, the apps only know its address.
const aiRelay = /^https:\/\/[a-z0-9.-]+(\/[\w./-]*)?$/i.test((process.env.AI_RELAY || '').trim()) ? process.env.AI_RELAY.trim() : '';
process.stdout.write('window.APP_CONFIG = ' + JSON.stringify({ mapsKey: key, firebase, version, aiRelay }) + ';\n');
