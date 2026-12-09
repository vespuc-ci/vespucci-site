// Shared by the pages and the contact Worker.

/** Public studio inbox: shown on the site and used as the contact form's sender. */
export const studioEmail = "hello@vespuc.ci";

/**
 * Cloudflare Turnstile site key (public). This is Cloudflare's always-pass test key; replace it with the real
 * widget's key before launch. The matching secret lives in the Worker secret TURNSTILE_SECRET.
 */
export const turnstileSiteKey = "1x00000000000000000000AA";

/** The contact Worker's endpoint. */
export const contactEndpoint = "/api/contact";
