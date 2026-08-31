# LinkedIn Profile API

A hosted HTTPS API that accepts a LinkedIn profile URL and returns structured JSON —
name, headline, location, about, experience, education, skills, certifications,
languages, and profile image — by calling LinkedIn's internal **Voyager** API directly
with an authenticated session. **No browser automation** (no Puppeteer/Playwright/Selenium)
is used anywhere in this project.

## Overview

`GET /profile?url=<linkedin-profile-url>` fetches the target profile's Voyager
`profileView` payload and normalizes it into a clean, flat schema. LinkedIn does not
expose a public API for this data, so the service authenticates as a real logged-in
LinkedIn user via that user's session cookie, exactly the way the LinkedIn web app
itself authenticates its own API calls.

## Setup

### 1. Get your own LinkedIn session credentials

Use a secondary/throwaway LinkedIn account if possible — this relies on an
undocumented, private API and is against LinkedIn's User Agreement (see
[Known limitations](#known-limitations)).

1. Log into linkedin.com in a browser.
2. Open DevTools → **Application** tab → Storage → Cookies → `https://www.linkedin.com`.
3. Copy the value of the `li_at` cookie → this is `LINKEDIN_LI_AT`.
4. Open DevTools → **Network** tab, filter by `voyager`, visit your own profile, click
   any voyager request → **Headers** → **Request Headers** → copy the exact value of
   `csrf-token` → this is `LINKEDIN_CSRF_TOKEN`.

### 2. Install and configure

```bash
npm install
cp .env.example .env
# fill in LINKEDIN_LI_AT and LINKEDIN_CSRF_TOKEN in .env
```

### 3. Run locally

```bash
npm run dev
```

Server listens on `PORT` (default `3000`).

### Developing without burning live requests

Set `USE_FIXTURES=true` in `.env` and drop a real (or anonymized) Voyager `profileView`
JSON response at `fixtures/profileView-sample.json` — see `fixtures/README.md`. Every
request then returns that fixture regardless of the `url` query param, which is enough
to exercise the full request/normalize/response pipeline without calling LinkedIn.

## API documentation

### `GET /profile?url=<linkedin-profile-url>`

**Query params**

| Param | Required | Description |
|---|---|---|
| `url` | yes | A `linkedin.com/in/<handle>` profile URL |

**Responses**

| Status | Meaning |
|---|---|
| `200` | Success, normalized profile JSON body |
| `400` | Missing or malformed `url` |
| `404` | Profile not found, private, or unreachable |
| `429` | Rate-limited by LinkedIn |
| `502` | LinkedIn session invalid/expired — re-extract `li_at`/`csrf-token` |
| `500` | Unexpected server error |

**Example request**

```bash
curl "https://<your-deployment>.onrender.com/profile?url=https://www.linkedin.com/in/someone"
```

**Example response**

```json
{
  "name": "Ada Lovelace",
  "headline": "Mathematician & Writer at Analytical Engines Inc.",
  "location": "London, United Kingdom",
  "about": "Working on the first published algorithm intended for machine processing.",
  "experience": [
    {
      "title": "Mathematician",
      "company": "Analytical Engines Inc.",
      "duration": "01/1842 - 01/1843",
      "description": "Wrote the first algorithm for the Analytical Engine."
    }
  ],
  "education": [
    {
      "school": "Self-taught",
      "degree": "Independent Study",
      "field": "Mathematics",
      "duration": "1832 - 1840"
    }
  ],
  "skills": ["Analytical Thinking"],
  "certifications": [
    { "name": "Certified Algorithm Designer", "issuer": "Royal Society", "date": "1843" }
  ],
  "languages": ["English"],
  "profile_image_url": "https://media.licdn.com/dms/image/.../400x400.jpg"
}
```

### `GET /health`

Liveness check, returns `{ "status": "ok" }`.

## Deployment (Render)

1. Push this repo to GitHub.
2. In Render, create a new **Web Service** from the repo — `render.yaml` in this repo
   configures the build (`npm install`) and start (`npm start`) commands automatically.
3. In the Render dashboard, set the environment variables `LINKEDIN_LI_AT` and
   `LINKEDIN_CSRF_TOKEN` under **Environment** (never in code or the repo).
4. Deploy. Render provisions a public HTTPS URL automatically.

## Approach

LinkedIn's own web client fetches profile data from its internal "Voyager" API
(`/voyager/api/identity/profiles/<publicIdentifier>/profileView`), authenticated by the
`li_at` session cookie plus a matching `csrf-token` header, rather than any public or
official LinkedIn API. This project:

1. Extracts the profile's public identifier from the input URL.
2. Calls the Voyager `profileView` endpoint directly with those two credentials plus the
   standard headers LinkedIn's own client sends (`x-restli-protocol-version`,
   `x-li-lang`, a browser `User-Agent`).
3. Normalizes the response — a `{ data, included }` structure where `included` is a flat
   array of every entity referenced in the payload, tagged by `$type` — into the target
   schema by indexing `included` by entity type and extracting the relevant fields from
   each (`Profile`, `Position`, `Education`, `Skill`, `Certification`, `Language`).

## Known limitations

- **Unofficial, private API.** This relies on LinkedIn's internal Voyager API, not a
  published/supported integration. LinkedIn can change response shapes or endpoints
  without notice, which would require updating `src/services/normalizer.js`.
- **Against LinkedIn's User Agreement.** Automated access to Voyager endpoints outside
  the LinkedIn web/app client violates LinkedIn's terms and risks the backing account
  being rate-limited, checkpointed, or restricted. Use a secondary account, keep request
  volume low, and don't parallelize requests.
- **No CAPTCHA/checkpoint handling.** If LinkedIn challenges the session with a security
  checkpoint, the API surfaces a `502` and the session credentials must be refreshed
  manually from a browser — there's no automated bypass.
- **Private/restricted profiles are unsupported** and will return `404`.
- **Session credentials expire.** `li_at` and the CSRF token are tied to a login session
  and need periodic re-extraction.
- **Field coverage depends on what's visible to the authenticated account** — e.g. some
  fields may be blank for 2nd/3rd-degree connections vs. 1st-degree.
