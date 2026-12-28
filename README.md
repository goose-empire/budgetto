<img src="app/icons/logo.svg" width="56" alt="">

# budgetto

A budget that runs from salary to salary. An installable app for phone and PC that works offline.

- `app/` the app itself: plain HTML, CSS and JavaScript, no framework
- `worker/` the small server: optional, syncs devices
- `scripts/` build, local server, icons
- `tests/` checks, all with made-up numbers

## Run it here

    npm install
    npm run dev            # http://localhost:8787/budgetto/, with sync
    npm test
    npm run test:browser   # needs: npx playwright install chromium

## Online

GitHub Pages serves it at https://tiroshko.com/budgetto/. Every push to `main` is tested and then published.

Once, in the repository: Settings > Pages, set Source to "GitHub Actions" and the custom domain to `tiroshko.com`. Pages needs a public repository, or GitHub Pro for a private one. The domain's records point to GitHub. Code and site are public and hold only the app, never any numbers.

## Sync server

Optional, on a free Cloudflare account: `npx wrangler login`, then `npm run deploy:sync`. Put the address it prints, plus `/sync`, into `budgetto.config.json` and push. Then turn on sync in the app: the server accepts one budget (`MAX_SPACES`), and the first one takes the place.

## Data

Everything is stored on the device. With sync on, records are encrypted on the device with a key made from the sync code. The server stores only unreadable blobs and cannot recover a lost code. "Save a backup" in Settings writes everything to one readable file, so keep that file private. Never commit it.

## Fonts and libraries

Martian Mono (SIL Open Font License, `app/fonts/OFL.txt`), qrcode-generator by Kazuhiko Arase (MIT, `app/qrcode.js`).
