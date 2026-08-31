const PROFILE_URL_PATTERN = /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#]+)\/?/i;

function extractPublicIdentifier(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return null;
  }

  const match = rawUrl.trim().match(PROFILE_URL_PATTERN);
  if (!match) {
    return null;
  }

  return decodeURIComponent(match[2]);
}

module.exports = { extractPublicIdentifier };
