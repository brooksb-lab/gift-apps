#!/usr/bin/env bash
# Vercel build (vercel.json). No secrets and no network: the live data files are fetched once a day by GitHub Actions
# (.github/workflows/pages.yml) and committed to data/, and config.js only holds public keys from the project's env.
set -euo pipefail
rm -rf _site && mkdir _site
cp -R index.html base marsh-light disc-golf brand-preview admin _site/
cp -R gift/mom gift/dad _site/
GITHUB_SHA="${VERCEL_GIT_COMMIT_SHA:-}" node scripts/write-config.mjs > _site/config.js
# What's live, for Gift HQ's deploy line (same origin, so it never depends on GitHub answering).
node -e 'const e=process.env;process.stdout.write(JSON.stringify({sha:(e.VERCEL_GIT_COMMIT_SHA||"").slice(0,7),msg:(e.VERCEL_GIT_COMMIT_MESSAGE||"").split("\n")[0].slice(0,90),at:new Date().toISOString()}))' > _site/admin/build.json
put(){ if [ -s "data/$1" ]; then cp "data/$1" "_site/$1"; else echo "$2" > "_site/$1"; fi; }
put disc-golf/events.json '{"events":[]}'
put disc-golf/divisions.json '{"events":{}}'
put disc-golf/results.json '{"results":[]}'
put disc-golf/player.json '{}'
put disc-golf/news.json '{"items":[]}'
put marsh-light/launches.json '{"launches":[]}'
put marsh-light/news.json '{"items":[]}'
put marsh-light/ebird.json '{"hotspots":[]}'
put marsh-light/events.json '{"events":[]}'
rm -f _site/marsh-light/icons/icon.svg _site/disc-golf/icons/icon.svg
echo "built $(du -sh _site | cut -f1)"
