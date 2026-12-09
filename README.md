# 2% Downloader

A small download site for my APKs and files. Works in any browser on Android, Windows, Mac and TV boxes, and can be installed like an app.

## Adding files
1. Copy the APK or file into the `files/` folder (GitHub's limit is 100 MB per file).
2. Commit and push (or drag it into the `files` folder on github.com -> Add file -> Upload files).
3. GitHub Actions rebuilds `catalog.json`, gives the file a permanent number (starting at 1000) and publishes the site.

Optional details per file go in `meta.json` under `items`:

```json
"My_App.apk": { "title": "My App", "version": "1.2.0", "description": "What's new", "aftv": "12345" }
```

## Admin (upload from your phone or PC)
Open `/admin.html` (or the Admin link in the app) and sign in with a GitHub **fine-grained token** limited to this repo with *Contents: Read and write*. You can then pick a file, review the auto-filled explanation, and publish. GitHub itself enforces who can write, so visitors without your token can only download.

For APKs the page reads the manifest on your device and shows people the real package name, version, Android version needed and every permission in plain English. You add the "what is it" text; the optional *Improve with Claude* button (needs your own API key) rewrites it from those facts.

Limits: about 95 MB per file through the GitHub API.

## Android app
`android/` is a small WebView app that shows the site, downloads files with Android's download manager and offers to install APKs. GitHub Actions builds it on every change and publishes `2pct-downloader.apk` under Releases ("app-latest"):
https://github.com/KRAN-K/2pctdownloader/releases/latest/download/2pct-downloader.apk

To keep your own signing key (so updates install over old versions), add repo secrets `KEYSTORE_BASE64` (and `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` if not the debug defaults). With your debug keystore:
```
gh secret set KEYSTORE_BASE64 --repo KRAN-K/2pctdownloader < <(base64 -w0 ~/.android/debug.keystore)
```

## Numbers
- **2pct number**: assigned automatically. Visitors type it into the box on the home page, or open `site/#1000`.
- **Downloader code (AFTVnews)**: made on the Generator page. go.aftvnews.com has a captcha and no API, so the page copies your link, opens their site, and you paste the number it gives back. Add it as `aftv` in `meta.json` to show it on the file's card.

## One-time setup
Repo Settings -> Pages -> Source: **GitHub Actions**.

## Local preview
```
node scripts/build-catalog.mjs
python -m http.server 8000
```
