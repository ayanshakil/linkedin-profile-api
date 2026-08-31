/**
 * Parses LinkedIn's Voyager `profileView` payload into the API's target schema.
 *
 * Voyager responses are shaped as `{ data, included }`: `data` is a thin root object
 * whose fields are entity references (URNs), and `included` is a flat array of every
 * entity referenced anywhere in the response, each tagged with a `$type`. We index
 * `included` by both entityUrn and by $type so we can pull out each section without
 * depending on the exact reference graph in `data`, which has shifted across LinkedIn
 * API versions.
 */

function indexIncluded(included) {
  const byUrn = new Map();
  const byType = new Map();

  for (const entity of included || []) {
    if (entity.entityUrn) {
      byUrn.set(entity.entityUrn, entity);
    }
    const type = entity.$type;
    if (!byType.has(type)) {
      byType.set(type, []);
    }
    byType.get(type).push(entity);
  }

  return { byUrn, byType };
}

function findAllByTypeSuffix(byType, suffix) {
  const results = [];
  for (const [type, entities] of byType.entries()) {
    if (type && type.endsWith(suffix)) {
      results.push(...entities);
    }
  }
  return results;
}

function findFirstByTypeSuffix(byType, suffix) {
  return findAllByTypeSuffix(byType, suffix)[0] || null;
}

function formatDate(dateObj) {
  if (!dateObj || typeof dateObj !== "object") return null;
  const { month, year } = dateObj;
  if (!year) return null;
  if (!month) return String(year);
  return `${String(month).padStart(2, "0")}/${year}`;
}

function formatDuration(timePeriod) {
  if (!timePeriod) return null;
  const start = formatDate(timePeriod.startDate);
  const end = formatDate(timePeriod.endDate);
  if (!start && !end) return null;
  return `${start || "?"} - ${end || "Present"}`;
}

function extractProfileImageUrl(profile) {
  const vectorImage =
    profile?.profilePicture?.displayImageReference?.vectorImage || profile?.profilePicture;

  if (!vectorImage || !vectorImage.rootUrl || !Array.isArray(vectorImage.artifacts)) {
    return null;
  }

  const largest = [...vectorImage.artifacts].sort(
    (a, b) => (b.width || 0) - (a.width || 0)
  )[0];

  if (!largest || !largest.fileIdentifyingUrlPathSegment) {
    return null;
  }

  return `${vectorImage.rootUrl}${largest.fileIdentifyingUrlPathSegment}`;
}

function normalizeExperience(byType) {
  return findAllByTypeSuffix(byType, "identity.profile.Position").map((position) => ({
    title: position.title || null,
    company: position.companyName || null,
    duration: formatDuration(position.timePeriod),
    description: position.description || null,
  }));
}

function normalizeEducation(byType) {
  return findAllByTypeSuffix(byType, "identity.profile.Education").map((education) => ({
    school: education.schoolName || null,
    degree: education.degreeName || null,
    field: education.fieldOfStudy || null,
    duration: formatDuration(education.timePeriod),
  }));
}

function normalizeSkills(byType) {
  return findAllByTypeSuffix(byType, "identity.profile.Skill")
    .map((skill) => skill.name)
    .filter(Boolean);
}

function normalizeCertifications(byType) {
  return findAllByTypeSuffix(byType, "identity.profile.Certification").map((cert) => ({
    name: cert.name || null,
    issuer: cert.authority || null,
    date: formatDate(cert.timePeriod?.startDate),
  }));
}

function normalizeLanguages(byType) {
  return findAllByTypeSuffix(byType, "identity.profile.Language")
    .map((lang) => lang.name)
    .filter(Boolean);
}

function normalizeProfileView(rawPayload) {
  const { byType } = indexIncluded(rawPayload?.included);

  const profile = findFirstByTypeSuffix(byType, "identity.profile.Profile");

  if (!profile) {
    throw new Error("Unrecognized LinkedIn response shape: no Profile entity found in `included`");
  }

  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || null;

  return {
    name,
    headline: profile.headline || null,
    location: profile.geoLocationName || profile.locationName || null,
    about: profile.summary || null,
    experience: normalizeExperience(byType),
    education: normalizeEducation(byType),
    skills: normalizeSkills(byType),
    certifications: normalizeCertifications(byType),
    languages: normalizeLanguages(byType),
    profile_image_url: extractProfileImageUrl(profile),
  };
}

module.exports = { normalizeProfileView };
