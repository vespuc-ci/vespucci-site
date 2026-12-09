import { z } from "zod";
import { contactEndpoint, studioEmail } from "../src/site";

// Static pages are served straight from assets; the Worker only runs for requests no asset matches,
// which in practice is POST /api/contact.

interface EmailAddress {
  email: string;
  name: string;
}
interface SendEmail {
  send(message: {
    from: string | EmailAddress;
    to: string;
    replyTo?: string | EmailAddress;
    subject: string;
    text: string;
  }): Promise<{ messageId: string }>;
}
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: Fetcher;
  EMAIL: SendEmail;
  /** Verified Email Routing destination that receives form submissions. */
  CONTACT_TO: string;
  /** Turnstile secret (`wrangler secret put TURNSTILE_SECRET`). */
  TURNSTILE_SECRET?: string;
}

const Submission = z.object({
  name: z.string().trim().min(1, "Please tell us your name.").max(200, "That name is too long."),
  email: z.email("Please enter a valid email address.").max(254, "That email address is too long."),
  message: z
    .string()
    .trim()
    .min(1, "Please write a message.")
    .max(5000, "Please keep the message under 5,000 characters."),
  // Honeypot: hidden from people, filled in by naive bots.
  website: z.string().optional(),
  "cf-turnstile-response": z.string().optional(),
});

const TurnstileResult = z.object({ success: z.boolean(), "error-codes": z.array(z.string()).optional() });

class FormError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

const fallback = `Something went wrong sending your message. Please email ${studioEmail} directly.`;

async function verifyTurnstile(token: string | undefined, secret: string | undefined, ip: string | null) {
  if (!secret) {
    throw new FormError(`The contact form isn't set up yet. Please email ${studioEmail} directly.`, 503);
  }
  if (!token) {
    throw new FormError("Please complete the verification check.");
  }
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (ip) {
    body.set("remoteip", ip);
  }
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const result = TurnstileResult.parse(await response.json());
  if (!result.success) {
    throw new FormError("The verification check failed. Please try again.");
  }
}

async function handleContact(request: Request, env: Env) {
  const form = Object.fromEntries(
    [...(await request.formData()).entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string")
  );
  const parsed = Submission.safeParse(form);
  if (!parsed.success) {
    throw new FormError(parsed.error.issues[0]?.message ?? "Please check the form and try again.");
  }
  const { name, email, message, website } = parsed.data;
  // Quietly accept honeypot hits so bots don't learn to skip the field.
  if (website) {
    return;
  }

  await verifyTurnstile(
    parsed.data["cf-turnstile-response"],
    env.TURNSTILE_SECRET,
    request.headers.get("CF-Connecting-IP")
  );

  if (!z.email().safeParse(env.CONTACT_TO).success) {
    console.error("CONTACT_TO is not a valid address; set it in wrangler.jsonc.");
    throw new FormError(`The contact form isn't set up yet. Please email ${studioEmail} directly.`, 503);
  }

  await env.EMAIL.send({
    from: { email: studioEmail, name: "Vespucci website" },
    to: env.CONTACT_TO,
    replyTo: { email, name },
    subject: `Contact form: ${name}`,
    text: `${message}\n\n—\n${name} <${email}>\nSent from the contact form at vespuc.ci/contact`,
  });
}

function reply(request: Request, error?: FormError) {
  const wantsJson = request.headers.get("Accept")?.includes("application/json") ?? false;
  if (wantsJson) {
    return Response.json(error ? { ok: false, error: error.message } : { ok: true }, { status: error?.status ?? 200 });
  }
  if (!error) {
    return Response.redirect(new URL("/contact/sent", request.url).href, 303);
  }
  // No-JS fallback: a bare page with the server's message and a way back.
  const escaped = error.message.replaceAll(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Message not sent — Vespucci</title><meta name="robots" content="noindex"/><body style="font-family:Georgia,serif;max-width:36rem;margin:4rem auto;padding:0 1.25rem"><h1 style="font-weight:400">Message not sent.</h1><p>${escaped}</p><p><a href="/contact">Back to the contact form</a></p></body></html>`,
    { status: error.status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== contactEndpoint) {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
    }
    try {
      await handleContact(request, env);
      return reply(request);
    } catch (error) {
      if (error instanceof FormError) {
        return reply(request, error);
      }
      console.error("Contact form failed:", error);
      return reply(request, new FormError(fallback, 502));
    }
  },
};
