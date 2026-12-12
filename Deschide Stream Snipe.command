#!/bin/zsh
# Dublu-click: porneste Stream-Snipe si il deschide in browser.
# Lasa fereastra Terminal deschisa cat folosesti aplicatia; Ctrl+C o opreste.

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")" || exit 1
URL="http://localhost:3000"

if curl -s -o /dev/null "$URL"; then
  echo "Stream-Snipe ruleaza deja. Il deschid in browser..."
  open "$URL"
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "Prima pornire: instalez dependintele (dureaza putin)..."
  npm install || { echo "npm install a esuat."; read -k1 "?Apasa o tasta pentru a inchide."; exit 1; }
fi

echo "Pornesc Stream-Snipe... browserul se deschide singur cand e gata."
( until curl -s -o /dev/null "$URL"; do sleep 1; done; open "$URL" ) &
npm run dev
