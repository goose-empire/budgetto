<img src="app/icons/logo.svg" width="56" alt="">

# budgetto

A budget that runs from salary to salary. An installable app for phone and PC that works offline.

- `app/` the app itself: plain HTML, CSS and JavaScript, no framework
- `worker/` the small server: serves the app and syncs devices
- `scripts/` build, local server, icons
- `tests/` checks, all with made-up numbers

## Run it here

    npm install
    npm run dev            # http://localhost:8787/budgetto/
    npm test
    npm run test:browser   # needs: npx playwright install chromium

## Put it on tiroshko.com/budgetto

It runs on Cloudflare Workers, and the free plan is enough for one person. The domain has to be a zone in the Cloudflare account, with its DNS record proxied (orange cloud).

1. In the Cloudflare dashboard, open Workers & Pages, create a Worker from a Git repository and choose this one.
2. Keep the deploy command `npx wrangler deploy`. `wrangler.jsonc` holds the address, the storage and the build.
3. Open https://tiroshko.com/budgetto/ and turn on sync there first. The server accepts one budget (`MAX_SPACES`), and the first one takes the place.

Every push to `main` then updates the app. Other pages on the domain are not touched.

## Data

Everything is stored on the device. With sync on, records are encrypted on the device with a key made from the sync code. The server stores only unreadable blobs and cannot recover a lost code. "Save a backup" in Settings writes everything to one readable file, so keep that file private. Never commit it.

## Fonts and libraries

Martian Mono (SIL Open Font License, `app/fonts/OFL.txt`), qrcode-generator by Kazuhiko Arase (MIT, `app/qrcode.js`).
