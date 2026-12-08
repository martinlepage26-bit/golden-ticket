#!/usr/bin/env bash
# Publishes app/ to Cloudflare Pages as the project "golden-ticket".
# Signs in to Cloudflare if needed and creates the project on first run.
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT=golden-ticket

wrangler whoami 2>/dev/null | grep -q "associated with" || wrangler login
wrangler pages project create "$PROJECT" --production-branch main 2>/dev/null \
  || echo "Project $PROJECT already exists."
wrangler pages deploy app --project-name "$PROJECT" --branch main --commit-dirty=true
