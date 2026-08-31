const cheerio = require("cheerio");

const PRONOUN_PATTERN = /^(he\/him|she\/her|they\/them|ze\/zir|ze\/hir)$/i;

function largestFromSrcset(img) {
  const srcset = img.attr("srcset") || img.attr("srcSet");
  if (!srcset) {
    return img.attr("src") || null;
  }

  const candidates = srcset.split(",").map((entry) => {
    const [url, width] = entry.trim().split(/\s+/);
    return { url, width: parseInt(width, 10) || 0 };
  });

  const largest = candidates.sort((a, b) => b.width - a.width)[0];
  return largest ? largest.url : img.attr("src") || null;
}

// Climbs from `el` one ancestor at a time, collecting the nearest following <p>
// sibling at each level, until a non-pronoun paragraph is found. LinkedIn's topcard
// nests the name several levels deep inside wrapper divs — an optional pronoun
// paragraph ("He/Him") sits as a sibling one level in, and the real headline
// paragraph sits as a sibling one level further out. Climbing (rather than a
// hardcoded depth) survives LinkedIn adding/removing a wrapper div between deploys.
function findFollowingParagraph($, el, maxClimb = 10) {
  let node = el;
  for (let i = 0; i < maxClimb && node.length; i++) {
    const nextP = node.next("p");
    if (nextP.length) {
      const text = nextP.text().trim();
      if (text && !PRONOUN_PATTERN.test(text) && text !== "·") {
        return nextP;
      }
    }
    node = node.parent();
  }
  return null;
}

function parseTopcard(html) {
  const $ = cheerio.load(html);
  const topcard = $('[id$="Topcard"]').first();

  if (topcard.length === 0) {
    return { name: null, headline: null, location: null, profile_image_url: null };
  }

  const name = topcard.find("h2").first().text().trim() || null;

  const photoImg = topcard.find('[componentkey="topcard-logo-image-referencekey"] img').first();
  const profile_image_url = photoImg.length ? largestFromSrcset(photoImg) : null;

  let location = null;
  const contactInfoLink = topcard.find('a[href*="/overlay/contact-info/"]').first();
  if (contactInfoLink.length) {
    const locationContainer = contactInfoLink.closest("p").parent();
    const firstP = locationContainer.children("p").first();
    const text = firstP.text().trim();
    if (text && text !== "·") {
      location = text;
    }
  }

  let headline = null;
  const h2 = topcard.find("h2").first();
  if (h2.length) {
    const headlineP = findFollowingParagraph($, h2);
    if (headlineP) {
      const text = headlineP.text().trim();
      headline = PRONOUN_PATTERN.test(text) ? null : text;
    }
  }

  return { name, headline, location, profile_image_url };
}

module.exports = { parseTopcard };
