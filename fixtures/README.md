# Fixtures

Drop real (or anonymized) Voyager `profileView` JSON responses here for local development
against `USE_FIXTURES=true`, so the parser can be exercised without hitting LinkedIn live.

`profileView-example.json` is a fabricated fixture (fake historical-figure data) committed
to the repo so the API can be run end-to-end with `USE_FIXTURES=true` and no real LinkedIn
credentials — see the README's "Developing without burning live requests" section.

To develop against a *real* response shape, save one as `profileView-sample.json` — the
raw JSON body of a request whose path contains `profileView`, captured from DevTools →
Network → filter `voyager` — and point `linkedinClient.js` at it. Real captures are
gitignored (anything in `fixtures/` except `profileView-example.json` and this README),
since they can contain personal profile information.
