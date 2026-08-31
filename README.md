# LinkedIn Profile API

A hosted HTTPS API that accepts a LinkedIn profile URL and returns structured JSON —
name, headline, location, about, experience, education, skills, certifications,
languages, and profile image — by making direct authenticated HTTP requests to
LinkedIn's own web endpoints. **No browser automation** (no Puppeteer/Playwright/
Selenium, no JS execution) is used anywhere in this project — every request is a plain
`axios.get()` with an authenticated session cookie, and every response is parsed as
static HTML/JSON text.

## Overview

`GET /profile?url=<linkedin-profile-url>` fetches a target profile's data from two kinds
of LinkedIn endpoints and merges the results:

1. **The main profile page** (`linkedin.com/in/<handle>/`) — LinkedIn server-renders the
   "topcard" (name, headline, location, profile photo) directly into the initial HTML.
2. **The profile "details" sub-pages** (`linkedin.com/flagship-web/in/<handle>/details/<section>/`)
   — `experience` is server-rendered HTML, one plain-text `<p>` per field. The equivalent
   pages for `education`, `skills`, `certifications`, and `languages` ship only a loading
   placeholder and are populated by a subsequent client-side JavaScript fetch — see
   [Known limitations](#known-limitations) for why those currently return empty.

Both are fetched with the same authenticated session cookie a real logged-in browser
would send, then parsed with `cheerio` (an HTML parser, not a browser).

## Setup

### 1. Get your own LinkedIn session credentials

Use a secondary/throwaway LinkedIn account if possible — this relies on undocumented
endpoints and is against LinkedIn's User Agreement (see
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

Set `USE_FIXTURES=true` in `.env`. Every request then returns the fabricated fixtures
committed under `fixtures/*-example.html` (a fictional "Ada Lovelace" profile) regardless
of the `url` query param, exercising the full fetch/parse/response pipeline without
calling LinkedIn or needing real credentials — see `fixtures/README.md`.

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
| `502` | LinkedIn session invalid/expired, or served a login/checkpoint page — re-extract `li_at`/`csrf-token` |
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
  "about": null,
  "experience": [
    {
      "title": "Mathematician",
      "company": "Analytical Engines Inc.",
      "duration": "Jan 1842 - Jan 1843 · 1 yr",
      "description": "Wrote the first published algorithm intended for machine processing."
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
  "skills": ["Analytical Thinking", "Mathematics"],
  "certifications": [
    { "name": "Certified Algorithm Designer", "issuer": "Royal Society", "date": "1843" }
  ],
  "languages": ["English"],
  "profile_image_url": "https://media.licdn.com/dms/image/.../800x800.jpg"
}
```

(Response above is from `USE_FIXTURES=true`; see [Known limitations](#known-limitations)
for why `about` is always `null`.)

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

Reverse engineering this went through three endpoint families before landing on the one
actually used:

1. **`/voyager/api/identity/profiles/<id>/profileView`** — the classic, widely-documented
   Voyager REST endpoint. Returns `410 Gone` on LinkedIn's current backend — fully
   retired.
2. **`/voyager/api/graphql?queryId=voyagerIdentityDashProfiles...`** — LinkedIn's current
   GraphQL-style Voyager API, captured from a real browser session (DevTools → Network →
   filter `voyager`). Authenticates successfully, but the specific query captured only
   resolves a profile's internal ID — it doesn't return headline/about/experience/etc.
   Finding the exact `queryId` + `variables` shape that returns full profile data would
   need more manual capture (LinkedIn versions these queries with an opaque hash per
   deploy), so this path wasn't pursued further given the time budget.
3. **The web pages LinkedIn's own frontend renders for signed-in users** — this is what
   the API actually uses:
   - `GET https://www.linkedin.com/in/<publicIdentifier>/` — server-renders only the
     "topcard" synchronously into the HTML (name, headline, location, photos); everything
     else on that page (About, Experience, Education, etc.) is an empty loading-skeleton
     hydrated client-side by JavaScript, so it's unavailable to a non-browser client.
   - `GET https://www.linkedin.com/flagship-web/in/<publicIdentifier>/details/experience/`
     *is* fully server-rendered: one entry per
     `[componentkey^="entity-collection-item-"]` block, each a flat sequence of `<p>`
     tags with obfuscated, non-semantic CSS class names. The equivalent `education`,
     `skills`, `certifications`, and `languages` pages are not — confirmed by re-fetching
     them after adding real entries to the test profile and finding no trace of that data
     anywhere in the response (the `education` page literally ships an
     `aria-label="In progress"` spinner SVG in place of content; `skills` ships only the
     page header/chrome). A real browser fills these in via a separate client-side fetch
     after the page loads, which a plain HTTP client never triggers — see
     [Known limitations](#known-limitations).

Both request types are authenticated the same way: the `li_at` session cookie plus a
matching `csrf-token` header (mirrored into a `JSESSIONID` cookie), exactly what a
logged-in browser sends — no separate API auth flow exists.

Parsing strategy: since LinkedIn's class names are dynamically obfuscated per deploy and
carry no semantic meaning, entries are classified by **content pattern** instead of CSS
selector — e.g. a date-range regex identifies the duration line regardless of its
position or class, `strong`-wrapped "Skills:" lines are pulled out separately. This is
far more resilient to LinkedIn's frequent front-end rebuilds than selecting by class name
would be, though it's still coupled to field *order* within each entry (see limitations
below). The topcard parser similarly avoids hardcoding DOM depth: it climbs from the
`<h2>` name element one ancestor at a time until it finds an ancestor with a following
`<p>` sibling, rather than assuming a fixed nesting depth.

## Known limitations

- **`about` is always `null`.** No direct-HTTP-accessible source for it was found: it's
  absent from the main profile page's server-rendered HTML (client-side hydrated only)
  and there is no `/details/about/` page (confirmed `404`). Getting it would likely
  require finding the specific GraphQL query LinkedIn's frontend calls to hydrate that
  section — not captured within the time budget.
- **`education`, `skills`, `certifications`, and `languages` currently return empty
  arrays for profiles that do have this data.** This was first mistaken for a parser bug
  (the account used during initial development had no entries in these sections, so the
  parsers looked untested-but-plausible), but adding real data and re-fetching live
  proved it's not a parsing problem at all: LinkedIn doesn't server-render these sections
  the way it does `experience`. The `education` details page ships a literal loading
  spinner (`aria-label="In progress"`) where the content should be; the `skills` page
  ships only its header chrome. A real browser fills these in via a client-side
  JavaScript fetch that happens after the page loads (and possibly only when navigated to
  via an in-app link click rather than a fresh page load) — a plain HTTP client, however
  it authenticates, never triggers that fetch, and the underlying request it makes was
  not found within the time budget (attempts included direct re-fetching after adding
  real data, and searching the target profile's own DevTools Network tab for the added
  content). `src/services/detailsParser.js`'s `parseEducation`/`parseSkills`/
  `parseCertifications`/`parseLanguages` are implemented and ready — they'll work
  correctly as soon as they're pointed at a response that actually contains this data —
  but no such direct-HTTP-accessible response was located. Honors, courses, and
  volunteering experience (requested but not in the original schema) use the same
  details-page template and were not pursued for the same reason. `experience` is the
  one exception: parsing *is* verified against a real profile with 6 real entries (5
  parsed correctly, see next point).
- **Grouped experience entries (multiple roles at one company) mis-parse.** When
  LinkedIn nests several roles under one company header (shown as a company name + total
  duration, followed by a list of individual roles), the flat content-pattern parser
  picks up the company header as if it were a single entry (e.g. title becomes the
  company name, duration becomes the group's total tenure instead of an individual
  role's dates) instead of expanding it into one entry per nested role. Untangling that
  needs a second parsing pass over the nested `<ul>`/`<li>` structure specifically for
  grouped entries — scoped out given the time budget in favor of correct single-role
  parsing, which covers the common case.
- **Unofficial, undocumented endpoints.** Both the topcard page and the details pages are
  LinkedIn's own web frontend routes, not a published/supported API. LinkedIn can change
  markup structure or retire these routes without notice (as happened to the old
  `profileView` REST endpoint — see Approach), which would require updating
  `src/services/topcardParser.js` / `detailsParser.js`.
- **Against LinkedIn's User Agreement.** Automated access outside LinkedIn's own web/app
  client violates LinkedIn's terms and risks the backing account being rate-limited,
  checkpointed, or restricted. Use a secondary account, keep request volume low, and
  don't parallelize requests across many profiles.
- **No CAPTCHA/checkpoint handling.** If LinkedIn challenges the session with a security
  checkpoint or serves a login page, the API detects this (by checking the response
  title/URL) and surfaces a `502` — there's no automated bypass; credentials must be
  refreshed manually from a browser.
- **Private/restricted profiles are unsupported** and will return `404`.
- **Session credentials expire.** `li_at` and the CSRF token are tied to a login session
  and need periodic re-extraction.
- **Field coverage depends on what's visible to the authenticated account** — e.g. some
  fields may be blank for 2nd/3rd-degree connections vs. 1st-degree.
