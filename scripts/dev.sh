#!/bin/zsh
# Local preview at http://localhost:8080/marsh-light/
# The Maps key is limited to localhost, so use localhost (not 127.0.0.1).
# Key: MAPS_KEY in the environment, e.g. from 1Password:
#   MAPS_KEY=$(op read "op://<vault>/<item>/credential") scripts/dev.sh
cd "$(dirname "$0")/.."
node scripts/write-config.mjs > config.js
node scripts/fetch-events.mjs > disc-golf/events.json || true
node scripts/fetch-launches.mjs > marsh-light/launches.json || true
node scripts/fetch-ebird.mjs > marsh-light/ebird.json || true
for a in marsh-light disc-golf; do node scripts/fetch-news.mjs $a > $a/news.json || true; done
echo "Serving http://localhost:8080/marsh-light/  (Maps key: $([ -n "$MAPS_KEY" ] && echo set || echo none))"
exec python3 -m http.server 8080 --bind 127.0.0.1
