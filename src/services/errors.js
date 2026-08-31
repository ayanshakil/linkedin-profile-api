class LinkedInSessionError extends Error {
  constructor(message = "LinkedIn session is invalid or expired") {
    super(message);
    this.name = "LinkedInSessionError";
  }
}

class LinkedInRateLimitError extends Error {
  constructor(message = "LinkedIn rate-limited this request") {
    super(message);
    this.name = "LinkedInRateLimitError";
  }
}

class ProfileNotFoundError extends Error {
  constructor(message = "Profile not found or unreachable") {
    super(message);
    this.name = "ProfileNotFoundError";
  }
}

module.exports = { LinkedInSessionError, LinkedInRateLimitError, ProfileNotFoundError };
