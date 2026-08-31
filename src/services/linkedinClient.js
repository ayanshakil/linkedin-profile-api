const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { LinkedInSessionError, LinkedInRateLimitError, ProfileNotFoundError } = require("./errors");

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const DETAIL_SECTIONS = ["experience", "education", "skills", "certifications", "languages"];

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
    "User-Agent": DEFAULT_USER_AGENT,
  };
}

function looksLikeLoginPage(html, finalUrl) {
  if (finalUrl && /\/(authwall|checkpoint|login)/i.test(finalUrl)) {
    return true;
  }
  const titleMatch = /<title>(.*?)<\/title>/i.exec(html || "");
  const title = titleMatch ? titleMatch[1] : "";
  return /sign in|join linkedin|security verification/i.test(title);
}

async function fetchHtml(url) {
  const response = await axios.get(url, {
    headers: buildHeaders(),
    timeout: 15000,
    validateStatus: () => true,
  });

  const finalUrl = response.request?.res?.responseUrl;

  if (response.status === 404) {
    throw new ProfileNotFoundError();
  }

  if (response.status === 999 || response.status === 401 || response.status === 403) {
    throw new LinkedInSessionError();
  }

  if (response.status === 429) {
    throw new LinkedInRateLimitError();
  }

  if (response.status !== 200) {
    throw new Error(`Unexpected LinkedIn response status: ${response.status} for ${url}`);
  }

  if (looksLikeLoginPage(response.data, finalUrl)) {
    throw new LinkedInSessionError("LinkedIn served a login/checkpoint page — session likely expired");
  }

  return response.data;
}

function fetchFixtureHtml(name) {
  const fixturePath = path.join(__dirname, "..", "..", "fixtures", `${name}.html`);
  if (!fs.existsSync(fixturePath)) {
    return null;
  }
  return fs.readFileSync(fixturePath, "utf-8");
}

async function fetchFullProfile(publicIdentifier) {
  if (process.env.USE_FIXTURES === "true") {
    const topcardHtml = fetchFixtureHtml("topcard-example");
    if (!topcardHtml) {
      throw new ProfileNotFoundError("USE_FIXTURES is enabled but fixtures/topcard-example.html was not found");
    }
    const sections = {};
    for (const section of DETAIL_SECTIONS) {
      sections[section] = fetchFixtureHtml(`details-${section}-example`);
    }
    return { topcardHtml, sections };
  }

  const topcardUrl = `https://www.linkedin.com/in/${encodeURIComponent(publicIdentifier)}/`;
  const detailUrl = (section) =>
    `https://www.linkedin.com/flagship-web/in/${encodeURIComponent(publicIdentifier)}/details/${section}/`;

  const [topcardHtml, ...sectionResults] = await Promise.all([
    fetchHtml(topcardUrl),
    ...DETAIL_SECTIONS.map((section) =>
      fetchHtml(detailUrl(section)).catch((err) => {
        if (err instanceof ProfileNotFoundError) return null;
        throw err;
      })
    ),
  ]);

  const sections = {};
  DETAIL_SECTIONS.forEach((section, i) => {
    sections[section] = sectionResults[i];
  });

  return { topcardHtml, sections };
}

module.exports = { fetchFullProfile };
