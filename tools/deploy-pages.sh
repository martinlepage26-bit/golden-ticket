#!/usr/bin/env bash
# Publishes this project to GitHub Pages as martinlepage26-bit/golden-ticket.
# Creates the public repo if it doesn't exist, pushes main, turns on Pages
# (built by .github/workflows/pages.yml from app/), and waits for the deploy.
set -euo pipefail
cd "$(dirname "$0")/.."

OWNER=martinlepage26-bit
REPO=golden-ticket
SITE="https://$OWNER.github.io/$REPO/"
DESC="Hand someone a golden ticket for a date, phone to phone."

login=$(gh api user -q .login) || { echo "gh is not signed in. Run: gh auth login"; exit 1; }
if [ "$login" != "$OWNER" ]; then
  echo "gh is signed in as $login, not $OWNER. Run: gh auth switch -u $OWNER"; exit 1
fi

if [ ! -d .git ]; then
  git init -q -b main
  git add -A
  git commit -q -F - <<'MSG'
Golden Ticket: hand someone a golden ticket for a date, phone to phone

Static PWA with love/crush/dinner tickets, QR, share sheet, NFC sticker
writing, foil unwrap and text-back RSVP. Published to GitHub Pages from
app/ by a workflow.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
MSG
  echo "Committed: $(git log --oneline -1)"
fi

if gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
  echo "Repo $OWNER/$REPO already exists; pushing to it."
else
  gh repo create "$OWNER/$REPO" --public --description "$DESC" --homepage "$SITE"
fi

git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$REPO.git"
# Use gh's login for this one push without changing your git config.
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -u origin main

if ! gh api "repos/$OWNER/$REPO/pages" >/dev/null 2>&1; then
  gh api -X POST "repos/$OWNER/$REPO/pages" -f build_type=workflow >/dev/null
  echo "GitHub Pages turned on."
  sleep 3
  gh workflow run pages.yml -R "$OWNER/$REPO"
fi

echo "Waiting for the deploy…"
sleep 8
run=$(gh run list -R "$OWNER/$REPO" --workflow pages.yml -L 1 --json databaseId -q '.[0].databaseId')
gh run watch "$run" -R "$OWNER/$REPO" --exit-status
echo
echo "Live at $SITE"
