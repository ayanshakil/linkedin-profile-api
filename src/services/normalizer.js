const { parseTopcard } = require("./topcardParser");
const {
  parseExperience,
  parseEducation,
  parseSkills,
  parseCertifications,
  parseLanguages,
} = require("./detailsParser");

// "about" has no known direct-HTTP-accessible source: it's absent from the main profile
// page's server-rendered HTML (only the topcard is server-rendered; About loads via
// client-side JS hydration) and there is no `/details/about/` page (confirmed 404).
// Always returned as null — see README known limitations.
function normalizeProfile({ topcardHtml, sections }) {
  const topcard = parseTopcard(topcardHtml);

  return {
    name: topcard.name,
    headline: topcard.headline,
    location: topcard.location,
    about: null,
    experience: parseExperience(sections.experience),
    education: parseEducation(sections.education),
    skills: parseSkills(sections.skills),
    certifications: parseCertifications(sections.certifications),
    languages: parseLanguages(sections.languages),
    profile_image_url: topcard.profile_image_url,
  };
}

module.exports = { normalizeProfile };
