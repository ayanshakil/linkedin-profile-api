const cheerio = require("cheerio");

const DATE_PATTERN =
  /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d{4}|\d+\s*(mo|mos|yr|yrs)\b|present|\b\d{4}\b/i;

// LinkedIn's detail pages (`/flagship-web/in/{id}/details/{section}/`) render each entry
// inside a `[componentkey^="entity-collection-item-"]` block as a flat sequence of <p>
// tags with obfuscated, non-semantic class names — so entries are classified by content
// pattern (a date-range regex) rather than by class name. Verified against real experience
// data, where a single (non-grouped) entry's <p> lines are, in order: title, "Company ·
// EmploymentType", date range, location, [description], [skills]. A "Skills:" line is
// wrapped in <strong> and extracted separately. Education/certifications reuse the same
// component and are assumed to follow the same [title, secondary-line, dates, ...] shape,
// but that assumption is UNVERIFIED against a real populated profile — see README known
// limitations. Grouped entries (multiple roles under one company, shown as a company
// header + nested role list) are also not specially handled — see known limitations.
function extractEntries(html) {
  const $ = cheerio.load(html);
  const entries = [];

  $('[componentkey^="entity-collection-item-"]').each((_, container) => {
    const $container = $(container);
    const lines = [];
    let skillsLine = null;

    $container.find("p").each((_, p) => {
      const $p = $(p);
      if ($p.find("strong").text().trim().toLowerCase().startsWith("skills")) {
        skillsLine = $p.text().replace(/^skills:\s*/i, "").trim();
        return;
      }
      const text = $p.text().trim();
      if (text) lines.push(text);
    });

    if (lines.length > 0) {
      entries.push({ lines, skillsLine });
    }
  });

  return entries;
}

function splitDateLine(lines) {
  const dateIndex = lines.findIndex((l) => DATE_PATTERN.test(l));
  if (dateIndex === -1) {
    return { dateLine: null, before: lines, after: [] };
  }
  return {
    dateLine: lines[dateIndex],
    before: lines.slice(0, dateIndex),
    after: lines.slice(dateIndex + 1),
  };
}

function firstSegment(text) {
  if (!text) return null;
  return text.split("·")[0].trim() || null;
}

function parseExperience(html) {
  if (!html) return [];

  return extractEntries(html).map(({ lines }) => {
    const { dateLine, before, after } = splitDateLine(lines);
    return {
      title: before[0] || null,
      company: firstSegment(before[1]),
      duration: dateLine,
      description: after[1] || null,
    };
  });
}

function parseEducation(html) {
  if (!html) return [];

  return extractEntries(html).map(({ lines }) => {
    const { dateLine, before } = splitDateLine(lines);
    const school = before[0] || null;
    const degreeField = before[1] || null;
    let degree = degreeField;
    let field = null;
    if (degreeField && degreeField.includes(",")) {
      const [first, ...rest] = degreeField.split(",");
      degree = first.trim();
      field = rest.join(",").trim() || null;
    }
    return { school, degree, field, duration: dateLine };
  });
}

function parseSkills(html) {
  if (!html) return [];

  return extractEntries(html)
    .map(({ lines }) => lines[0])
    .filter(Boolean);
}

function parseCertifications(html) {
  if (!html) return [];

  return extractEntries(html).map(({ lines }) => {
    const { dateLine, before } = splitDateLine(lines);
    return {
      name: before[0] || null,
      issuer: before[1] || null,
      date: dateLine,
    };
  });
}

function parseLanguages(html) {
  if (!html) return [];

  return extractEntries(html)
    .map(({ lines }) => lines[0])
    .filter(Boolean);
}

module.exports = { parseExperience, parseEducation, parseSkills, parseCertifications, parseLanguages };
