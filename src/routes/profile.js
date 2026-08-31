const express = require("express");
const { extractPublicIdentifier } = require("../utils/profileUrl");
const { fetchProfileView } = require("../services/linkedinClient");
const { normalizeProfileView } = require("../services/normalizer");
const { LinkedInSessionError, LinkedInRateLimitError, ProfileNotFoundError } = require("../services/errors");

const router = express.Router();

router.get("/profile", async (req, res) => {
  const { url } = req.query;

  const publicIdentifier = extractPublicIdentifier(url);
  if (!publicIdentifier) {
    return res.status(400).json({
      error: "Provide a valid LinkedIn profile URL, e.g. ?url=https://www.linkedin.com/in/someone",
    });
  }

  try {
    const rawPayload = await fetchProfileView(publicIdentifier);
    const profile = normalizeProfileView(rawPayload);
    return res.status(200).json(profile);
  } catch (err) {
    if (err instanceof ProfileNotFoundError) {
      return res.status(404).json({ error: "Profile not found, private, or unreachable" });
    }
    if (err instanceof LinkedInSessionError) {
      return res.status(502).json({ error: "LinkedIn session invalid or expired", detail: err.message });
    }
    if (err instanceof LinkedInRateLimitError) {
      return res.status(429).json({ error: "Rate limited by LinkedIn, try again later" });
    }
    console.error(err);
    return res.status(500).json({ error: "Unexpected server error" });
  }
});

module.exports = router;
