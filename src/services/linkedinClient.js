const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { LinkedInSessionError, LinkedInRateLimitError, ProfileNotFoundError } = require("./errors");

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function buildHeaders() {
  const liAt = process.env.LINKEDIN_LI_AT;
  const csrfToken = process.env.LINKEDIN_CSRF_TOKEN;

  if (!liAt || !csrfToken) {
    throw new LinkedInSessionError(
      "LINKEDIN_LI_AT and LINKEDIN_CSRF_TOKEN must be set (see .env.example)"
    );
  }

  return {
    Cookie: `li_at=${liAt}; JSESSIONID="${csrfToken}"`,
    "csrf-token": csrfToken,
    "x-restli-protocol-version": "2.0.0",
    "x-li-lang": "en_US",
    Accept: "application/vnd.linkedin.normalized+json+2.1",
    "User-Agent": DEFAULT_USER_AGENT,
  };
}

function fetchFromFixture() {
  const fixturesDir = path.join(__dirname, "..", "..", "fixtures");
  // Prefer a real captured response if present; fall back to the committed demo fixture.
  const candidatePaths = [
    path.join(fixturesDir, "profileView-sample.json"),
    path.join(fixturesDir, "profileView-example.json"),
  ];

  const fixturePath = candidatePaths.find((p) => fs.existsSync(p));
  if (!fixturePath) {
    throw new ProfileNotFoundError(
      `USE_FIXTURES is enabled but no fixture file was found in ${fixturesDir}.`
    );
  }

  return JSON.parse(fs.readFileSync(fixturePath, "utf-8"));
}

async function fetchProfileView(publicIdentifier) {
  if (process.env.USE_FIXTURES === "true") {
    return fetchFromFixture();
  }

  const url = `https://www.linkedin.com/voyager/api/identity/profiles/${encodeURIComponent(
    publicIdentifier
  )}/profileView`;

  try {
    const response = await axios.get(url, {
      headers: buildHeaders(),
      timeout: 15000,
      validateStatus: () => true,
    });

    if (response.status === 200) {
      return response.data;
    }

    if (response.status === 999 || response.status === 401 || response.status === 403) {
      throw new LinkedInSessionError();
    }

    if (response.status === 429) {
      throw new LinkedInRateLimitError();
    }

    if (response.status === 404) {
      throw new ProfileNotFoundError();
    }

    throw new Error(`Unexpected LinkedIn response status: ${response.status}`);
  } catch (err) {
    if (
      err instanceof LinkedInSessionError ||
      err instanceof LinkedInRateLimitError ||
      err instanceof ProfileNotFoundError
    ) {
      throw err;
    }
    throw new Error(`Failed to reach LinkedIn: ${err.message}`);
  }
}

module.exports = { fetchProfileView };
