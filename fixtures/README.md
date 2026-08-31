# Fixtures

The `*-example.html` files here are fabricated (fake "Ada Lovelace" profile data)
fixtures committed to the repo so the API can be run end-to-end with `USE_FIXTURES=true`
and no real LinkedIn credentials — see the README's "Developing without burning live
requests" section. They match the real, verified structure of LinkedIn's server-rendered
topcard and details pages (see the README's "Approach" section).

| File | Simulates |
|---|---|
| `topcard-example.html` | `GET linkedin.com/in/<id>/` |
| `details-experience-example.html` | `GET .../details/experience/` |
| `details-education-example.html` | `GET .../details/education/` |
| `details-skills-example.html` | `GET .../details/skills/` |
| `details-certifications-example.html` | `GET .../details/certifications/` |
| `details-languages-example.html` | `GET .../details/languages/` |

To develop against a *real* captured page instead, save one as e.g.
`topcard-sample.html` or `details-experience-sample.html` and update
`src/services/linkedinClient.js`'s `fetchFixtureHtml` calls to read it. Real captures are
gitignored (anything in `fixtures/` except the `*-example.html` files and this README),
since they can contain personal profile information.
