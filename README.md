# Golden Ticket

A no-install web app (PWA) for handing someone a golden ticket for a date, phone to phone.
Pick the kind of date — ❤ love, ★ crush or 🍴 dinner — add a line, when and where, and hand it over.
The person receiving it tears open a foil wrapper in that date's colour, sees the ticket, and can text back
"Yes, I'm in", "Ask me another day" or "Not this time", or save your number.

## How the hand-off works

There is no cross-platform "touch phones together" API open to apps: Apple's NameDrop is iPhone-only and
closed to third parties, and Android Beam was removed. So the app offers every real path:

| Their phone | Best way |
|---|---|
| iPhone, from an iPhone | **Share → AirDrop** |
| Android, from an Android | **Share → Quick Share** |
| Anything, from anything | **Show QR code** — they point their camera at your screen |
| Anything, by tapping | **Write to an NFC sticker** (needs Chrome on Android to write). Stick it on a paper ticket; any iPhone (XS or newer) or NFC Android opens it with a tap |
| Anywhere | **Copy link** into any chat |

The recipient needs nothing installed — the ticket opens in their browser.

## Privacy

The whole ticket is encoded in the link after `#t=`. The part after `#` is never sent to the web server,
and nothing is stored anywhere except your own phone (your name, number and a list of tickets you made, in
local storage). Anyone who has a ticket's link can open it.

## Run locally

```bash
python3 tools/dev-server.py 8765
```

Then open http://localhost:8765/app/. Share sheet, NFC and offline mode need HTTPS on a real phone,
so for phones, deploy it.

## Deploy

Live at **https://golden-ticket-qcq.pages.dev/** (Cloudflare Pages, project `golden-ticket`).

`app/` is a plain static site. To publish changes, run `bash tools/deploy-cloudflare.sh` (signs in to
Cloudflare with wrangler if needed). `og:image` and `og:url` in `app/index.html` point at that address;
change them if you host it elsewhere.

`.github/workflows/pages.yml` can also publish to GitHub Pages
(`https://martinlepage26-bit.github.io/golden-ticket/`), but only when started by hand from the Actions tab.

## Files

- `app/index.html`, `app/styles.css`, `app/app.js` — the app
- `app/qr.js` — self-contained QR code generator (no network, no dependencies)
- `app/sw.js`, `app/manifest.webmanifest`, `app/icons/` — install-to-home-screen and offline support
- `tools/qr-browser-test.html` — decodes generated QR codes (versions 1–40) with the browser's barcode reader
- `tools/deploy-cloudflare.sh` — publish to Cloudflare Pages
- `tools/deploy-pages.sh`, `.github/workflows/pages.yml` — first-time GitHub setup and optional GitHub Pages publish
- `tools/render-assets.html`, `tools/icon-src/` — regenerate icons and the link-preview image (via the dev server)
