# Lineups10 — GitHub Pages Video Library

This version is built specifically for GitHub Pages.

It does **not** expose the YouTube API key in browser JavaScript. A GitHub Actions workflow retrieves the channel videos, creates `videos.json`, and deploys the finished website.

## Repository structure

Upload these files and folders directly to the repository root:

```text
.github/
.nojekyll
scripts/
app.js
index.html
style.css
videos.json
README.md
```

Do not upload the outer downloaded folder as one nested folder. `index.html` must appear at the top level of the repository.

## GitHub setup

### 1. Upload the files

Create a repository or open your existing website repository. Upload the **contents** of this folder to the repository root and commit them to the `main` branch.

### 2. Add the YouTube API key as a secret

In the repository, open:

```text
Settings → Secrets and variables → Actions → New repository secret
```

Use this exact name:

```text
YOUTUBE_API_KEY
```

Paste your YouTube Data API v3 key as the value.

Because the key is stored as a GitHub secret and used by GitHub Actions, it is not published in `app.js` or shown to website visitors.

In Google Cloud, restrict the key to **YouTube Data API v3**. An HTTP-referrer restriction is not needed for this Actions-based version.

### 3. Select GitHub Actions for Pages

Open:

```text
Settings → Pages
```

Under **Build and deployment**, set **Source** to:

```text
GitHub Actions
```

### 4. Run the workflow

Open:

```text
Actions → Update YouTube videos and deploy Pages → Run workflow
```

Manual runs request a complete YouTube refresh. Scheduled runs check for new uploads twice an hour. They reuse older entries when the first page and video count agree with the previous catalog, and refresh the entire library at least every six hours when YouTube is available.

Pushes deploy the latest valid catalog without using YouTube quota. Each run compares the published `videos.json` with the repository copy and uses the newer valid snapshot for this channel. If YouTube is unavailable or the quota is exhausted, the build logs a warning and keeps that snapshot with its original timestamp. A build with neither a working API nor a valid snapshot fails to avoid publishing an empty library.

## GitHub Pages address

For a project repository, the address normally looks like:

```text
https://YOUR-USERNAME.github.io/REPOSITORY-NAME/
```

For a repository named `YOUR-USERNAME.github.io`, the address is:

```text
https://YOUR-USERNAME.github.io/
```

## Video catalog

The build writes `videos.json` for the website and `videos-data.js` for offline browsing from the same data. These files are deployed with Pages. Scheduled runs do not commit them back to Git. Run `node --test scripts/fetch-videos.test.mjs` to check refresh and fallback behavior offline.

## Common errors

### 404 page

Make sure `index.html` is at the repository root and that Pages is configured to use GitHub Actions.

### Workflow says `Missing YOUTUBE_API_KEY`

The repository secret is missing or its name is not exactly `YOUTUBE_API_KEY`.

### YouTube API error

Confirm that YouTube Data API v3 is enabled in the same Google Cloud project as the API key and that the key is allowed to use that API.
