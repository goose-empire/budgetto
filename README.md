<img src="app/icons/logo.svg" width="56" alt="">

# budgetto

A budget that runs from salary to salary. An installable app for phone and PC that works offline.

- `app/` the app itself: plain HTML, CSS and JavaScript, no framework
- `cloud/` Google sign-in and sync through Firebase, optional
- `firestore.rules` who may read and write: only the owner of a budget
- `scripts/` build, local server, icons
- `tests/` checks, all with made-up numbers

## Run it here

    npm install
    npm run dev            # http://localhost:8787/, with a local Firebase (needs Java 25)
    npm test
    npm run test:browser   # needs: npx playwright install chromium

## Online

GitHub Pages serves it at https://budgetto.tiroshko.com/. Every push to `main` is tested and then published.

Once, in the repository: Settings > Pages, set Source to "GitHub Actions" and the custom domain to `budgetto.tiroshko.com`. Pages needs a public repository, or GitHub Pro for a private one. At the domain's DNS, `budgetto` is a CNAME to `goose-empire.github.io`. Code and site are public and hold only the app, never any numbers.

## Sign-in and sync

Uses Firebase on its free plan: Authentication with Google, and Cloud Firestore. In the Firebase console:

1. Project settings > Your apps: add a web app and copy its config into `firebase` in `budgetto.config.json`. The config is public by design. Access is decided by the rules, not by the key. `googleClientId` is the web client ID shown under Authentication > Google.
2. Authentication: enable Google, and add `budgetto.tiroshko.com` to the authorized domains. In the Google Cloud console, under Credentials, add `https://budgetto.tiroshko.com/` to the authorized redirect URIs of that web client.
3. Firestore: create the database in production mode and publish `firestore.rules`. After changing that file, publish it there again.

## Data

Everything is stored on the device and works offline. After signing in, the records are also kept in Firestore, readable only by that Google account and by whoever manages the Firebase project. Signing out removes them from the device. "Save a backup" in Settings writes everything to one readable file, so keep that file private. Never commit it.

## Fonts and libraries

Martian Mono (SIL Open Font License, `app/fonts/OFL.txt`), Firebase JavaScript SDK (Apache 2.0).
