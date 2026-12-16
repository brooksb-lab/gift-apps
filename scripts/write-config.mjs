// Writes config.js for the deploy. The Maps key comes from the MAPS_KEY secret
// (GitHub Actions) or env (local dev). Never committed: config.js is in .gitignore.
const key = (process.env.MAPS_KEY || '').trim();
process.stdout.write('window.APP_CONFIG = ' + JSON.stringify({ mapsKey: key }) + ';\n');
