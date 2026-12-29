# CONTEXT.md — amplify-web-app
# Maintainer notes. Setup is in README.md.
# Last updated: 2026-12-28

## What this repo is
Generic, cloneable web frontend add-on for aws-cdk-cognito-s3-base.
Provides slideshow, dropbox, and calendar as a static web app.
Served via Amplify Hosting (static files only).
No pipeline-deploy. No CDK. No Amplify SDK.

## Repo family
Full map: [aws-cdk-cognito-s3-base](https://github.com/ltm893/aws-cdk-cognito-s3-base#repo-family). This repo is the website template. Neighbors are in [README.md](README.md#repo-family).

## How to use this repo

### For forkers
1. Fork this repo and rename it to `your-domain-web` or similar
2. Deploy `aws-cdk-cognito-s3-base`, then `aws-cdk-dropbox`. `aws-cdk-calendar` and `aws-cdk-pdf-search` are optional. `aws-cdk-video-convert` needs `aws-cdk-dropbox` so users can open the finished MP4.
3. Create a new Amplify Hosting app connected to your fork
4. Set environment variables in the Amplify console (see below). The region variable is `APP_REGION`. Leave `CALENDAR_API_URL`, `PDF_SEARCH_API_URL`, and `VIDEO_CONVERT_API_URL` blank to hide those tools.
5. Deploy — `amplify.yml` generates `dliv_outputs.json` from env vars at build time
6. Your real AWS resource IDs never touch the repo

### For your personal deployment (dliv.com)
Fork this repo as `dliv-web`, set env vars in Amplify console, deploy.

## amplify.yml build step
Generates `dliv_outputs.json` from Amplify environment variables at build time.
No real values ever committed to the repo.

## Environment variables (set in Amplify console)
| Variable | Description | Example |
|----------|-------------|---------|
| `APP_REGION` | `aws_region` from `dropbox_outputs.json`. Written to `aws_region`. Sign-in calls `cognito-idp.${aws_region}`. | `us-east-1` |
| `USER_POOL_ID` | `auth.user_pool_id` from `dropbox_outputs.json` | `us-east-1_XXXXXXXXX` |
| `USER_POOL_CLIENT_ID` | `auth.user_pool_client_id` from `dropbox_outputs.json`. Not the client id in `base_outputs.json`. | `xxxxxxxxxxxxxxxxxx` |
| `DROPBOX_API_URL` | `api.base_url` from `dropbox_outputs.json` | `https://xxx.execute-api...` |
| `CALENDAR_API_URL` | Optional aws-cdk-calendar API URL. Blank hides Calendar. | `https://xxx.execute-api...` |
| `SLIDESHOW_API_URL` | Slideshow API URL. Blank uses `DROPBOX_API_URL`. | `https://xxx.execute-api...` |
| `PDF_SEARCH_API_URL` | Optional aws-cdk-pdf-search API URL. Blank hides PDF search. | `https://xxx.execute-api...` |
| `VIDEO_CONVERT_API_URL` | Optional aws-cdk-video-convert API URL. Blank hides the video tools. Deploy Dropbox first. | `https://xxx.execute-api...` |
| `SITE_TITLE` | Site name for the sidebar and browser tab. | |
| `SITE_TAGLINE` | Line under the nav title. | |
| `SITE_FOOTER` | Line at the bottom of the nav. | |
| `SITE_PDF_SEARCH_LABEL` | Renames the PDF search nav item. Blank keeps PDF Search. | |
| `SITE_SHARED_LABEL` | Dropbox shared-tab label. Blank shows All users. | |
| `SITE_LINKS` | Optional JSON array of `{label, href}` nav links. Blank hides them. `href` must be `http:` or `https:`. | `[]` |

## Architecture
- NO pipeline-deploy — ever
- NO Amplify SDK — auth.js uses raw Cognito SRP (USER_PASSWORD_AUTH)
- Tokens stored in localStorage — they survive a browser restart
- Config read from dliv_outputs.json at runtime (fetch on page load)
- dliv_outputs.json generated at build time from env vars — never committed

## Files
| File | Description |
|------|-------------|
| `frontend/index.html` | Main page — slideshow + dropbox |
| `frontend/calendar.html` | Calendar page |
| `frontend/auth.js` | Raw Cognito SRP — no Amplify SDK |
| `frontend/albumSlideShow.js` | Slideshow |
| `frontend/slideshowShare.js` | Shareable links for public slideshows |
| `frontend/privateFiles.js` | Dropbox file browser |
| `frontend/calendar.js` | Calendar CRUD |
| `frontend/slideshow.css` | Shared styles |
| `frontend/dliv_outputs.json` | gitignored — generated at build time |
| `frontend/dliv_outputs.example.json` | committed — schema for forkers |
| `amplify.yml` | Amplify Hosting build — generates config, no pipeline-deploy |

## dliv_outputs.json schema
```json
{
  "version": "1",
  "aws_region": "...",
  "auth": {
    "user_pool_id":        "...",
    "user_pool_client_id": "..."
  },
  "dropbox":   { "api_url": "..." },
  "calendar":  { "api_url": "..." },
  "slideshow": { "api_url": "..." },
  "pdfSearch": { "api_url": "..." },
  "videoConvert": { "api_url": "..." },
  "site": {
    "title": "",
    "tagline": "",
    "footer": "",
    "pdfSearchLabel": "",
    "sharedLabel": "",
    "links": [{ "label": "...", "href": "https://..." }]
  }
}
```

## Structure
```
amplify-web-app/
├── frontend/
│   ├── index.html
│   ├── calendar.html
│   ├── auth.js
│   ├── albumSlideShow.js
│   ├── slideshowShare.js
│   ├── privateFiles.js
│   ├── calendar.js
│   ├── slideshow.css
│   ├── dliv_outputs.json          ← gitignored — generated at build time
│   └── dliv_outputs.example.json  ← committed — schema
├── amplify.yml
├── CONTEXT.md
└── .gitignore
```

## Status
`amplify.yml` already writes `frontend/dliv_outputs.json` from the Amplify branch env vars. That file is gitignored. `dliv_outputs.example.json` is the committed schema.

Fork this repo for a new domain. `dliv-web` is the dliv.com deployment of this template, not the repo to fork. Pushing this repo does not rebuild that site. Amplify clones `TEMPLATE_REF` only while building `dliv-web`. Rebuild that Amplify branch after the matching branch here is updated. The GitHub repo is `amplify-web-app`. An existing `web-app-893` checkout is the same tree.

All DLIV Users does not add files or folders. A video there can be renamed or moved inside Videos. Mine uses **Move** to place a file or folder somewhere else in that account. Music, Photos, and Videos stay where they are. **Share on DLIV** copies a Music, Photos, or Videos file or album into a folder named for that account. Every file has **Share**, which opens the device share sheet with that file, and **Remove**. A file larger than 80 MB shares a 12-hour download link instead.

**Edit My Slideshow** lists the signed-in user's slideshows. Expanding one shows each photo with **Use when shared** and **Remove**. **Use when shared** sets the picture Messages shows for that slideshow link. Until a photo is chosen, the first photo is used.

Forgot password is on the sign-in forms. Cognito emails a code, and the form then shows only the code and the new password. The email text is the verification template in `aws-cdk-cognito-s3-base`.

`git push` runs `npm test` with Node 20. Install the hook once with `bash scripts/install-git-hooks.sh`. `SKIP_TESTS=1` skips it.

Calendar, PDF search, and video convert stay off when `CALENDAR_API_URL`, `PDF_SEARCH_API_URL`, and `VIDEO_CONVERT_API_URL` are blank.
