#!/bin/bash
# One-time setup of the AI console relay, run on Brooks's Mac from this folder:
#   cd ~/Projects/gift-apps/worker && ./setup.sh
# It signs in to Cloudflare in the browser, makes the usage store, asks for the Anthropic key
# (paste it from 1Password into this terminal only, never into a chat), deploys,
# and tells the apps where the relay is. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
REPO=brooksb-lab/gift-apps

echo "1/5 Installing the relay's tools"
npm install --no-audit --no-fund

echo "2/5 Signing in to Cloudflare (a browser window opens)"
npx wrangler whoami >/dev/null 2>&1 || npx wrangler login

echo "3/5 Making the usage store"
if grep -q REPLACE_WITH_KV_ID wrangler.toml; then
  ID=$(npx wrangler kv namespace list 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const x=JSON.parse(s).find(n=>(n.title==="USAGE"||/-USAGE$/.test(n.title)));if(x)console.log(x.id)}catch(e){}})')
  if [ -z "$ID" ]; then ID=$(npx wrangler kv namespace create USAGE </dev/null 2>&1 | grep -oE '[0-9a-f]{32}' | head -1); fi
  if [ -z "$ID" ]; then echo "Couldn't make the usage store. Run: npx wrangler kv namespace create USAGE"; exit 1; fi
  sed -i '' "s/REPLACE_WITH_KV_ID/$ID/" wrangler.toml 2>/dev/null || sed -i "s/REPLACE_WITH_KV_ID/$ID/" wrangler.toml
fi

echo "4/5 The Anthropic key. Copy it from 1Password, paste it here, press Return. It goes straight to Cloudflare."
npx wrangler secret put ANTHROPIC_API_KEY

echo "5/5 Deploying"
OUT=$(npx wrangler deploy 2>&1 | tee /dev/stderr)
URL=$(printf '%s' "$OUT" | grep -oE 'https://[a-z0-9.-]+\.workers\.dev' | head -1)
if [ -z "$URL" ]; then echo "Deployed, but I couldn't read its address. Set it with: gh variable set AI_RELAY --repo $REPO --body https://..."; exit 1; fi
curl -fsS -H "Origin: https://brooksb-lab.github.io" "$URL/health" && echo
if command -v gh >/dev/null; then
  gh variable set AI_RELAY --repo "$REPO" --body "$URL"
  gh workflow run pages.yml --repo "$REPO" && echo "The apps pick up the relay in the next deploy (a few minutes)."
else
  echo "Now set the GitHub variable AI_RELAY to $URL (repo Settings > Secrets and variables > Actions > Variables) and re-run the deploy."
fi
echo "Done. Commit worker/wrangler.toml so the store's id is kept (it isn't a secret)."
