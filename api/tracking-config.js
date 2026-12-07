/*
 * Public marketing-tag configuration for the static site.
 *
 * Pixel and partner IDs are not secrets (they ship in the browser once a
 * visitor accepts marketing cookies), but they are not written into the HTML.
 * Set them as Vercel environment variables. This route returns only those
 * IDs, and only when the value is a short numeric string. Anything else is
 * treated as unset so the page does not load that tag.
 *
 *   META_PIXEL_ID or NEXT_PUBLIC_META_PIXEL_ID
 *   LINKEDIN_PARTNER_ID or NEXT_PUBLIC_LINKEDIN_PARTNER_ID
 *   LINKEDIN_CONVERSION_DEMO       (optional, demo booked)
 *   LINKEDIN_CONVERSION_CONTACT    (optional, contact form sent)
 *
 * js/marketing-pixels.js fetches this after marketing consent. A missing ID
 * is an empty string and that tag is not loaded.
 */
'use strict';

var ID_RE = /^[0-9]{4,20}$/;

function cleanId(value) {
  if (value == null) return '';
  var text = String(value).trim();
  return ID_RE.test(text) ? text : '';
}

function firstId(env, keys) {
  for (var i = 0; i < keys.length; i++) {
    var cleaned = cleanId(env[keys[i]]);
    if (cleaned) return cleaned;
  }
  return '';
}

function publicConfig(env) {
  env = env || {};
  return {
    metaPixelId: firstId(env, ['META_PIXEL_ID', 'NEXT_PUBLIC_META_PIXEL_ID']),
    linkedInPartnerId: firstId(env, ['LINKEDIN_PARTNER_ID', 'NEXT_PUBLIC_LINKEDIN_PARTNER_ID']),
    linkedInConversionDemo: firstId(env, ['LINKEDIN_CONVERSION_DEMO']),
    linkedInConversionContact: firstId(env, ['LINKEDIN_CONVERSION_CONTACT'])
  };
}

function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  var body = publicConfig(process.env);
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(200).json(body);
    return;
  }
  res.statusCode = 200;
  res.end(JSON.stringify(body));
}

module.exports = handler;
module.exports.publicConfig = publicConfig;
module.exports.cleanId = cleanId;
