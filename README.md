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
