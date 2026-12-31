export const SESSION_TTL_SECONDS = 24 * 60 * 60;
export const BROWSER_TTL_SECONDS = 30 * 24 * 60 * 60;
export const MAX_BODY_BYTES = 32 * 1024;

export const SESSION_COOKIE = "incidentpilot_session";
export const BROWSER_COOKIE = "incidentpilot_browser";

const encoder = new TextEncoder();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class SecurityError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "SecurityError";
  }
}

export interface SignedIdentity {
  id: string;
  expiresAt: number;
}

// Encode signatures using URL-safe Base64.
function encodeBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = normalized.padEnd(
    Math.ceil(normalized.length / 4) * 4,
    "=",
  );

  return Uint8Array.from(
    atob(padded),
    (character) => character.charCodeAt(0),
  );
}

// Import a server-only HMAC signing key.
async function importSigningKey(
  secret: string,
): Promise<CryptoKey> {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new SecurityError(
      503,
      "Security configuration is unavailable.",
    );
  }

  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256",
    },
    false,
    ["sign", "verify"],
  );
}

// Sign an identity with an expiration and cookie-specific purpose.
// Session and browser tokens cannot be substituted for each other.
export async function signIdentity(
  id: string,
  purpose: string,
  secret: string,
  ttlSeconds: number,
): Promise<string> {
  if (!UUID_PATTERN.test(id)) {
    throw new Error("Invalid identity");
  }

  const expiresAt =
    Math.floor(Date.now() / 1000) + ttlSeconds;

  const payload = `${id}.${expiresAt}`;

  const key = await importSigningKey(secret);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${purpose}.${payload}`),
  );

  return `${payload}.${encodeBase64Url(
    new Uint8Array(signature),
  )}`;
}

// Validate token integrity and expiration.
export async function verifyIdentity(
  token: string | null,
  purpose: string,
  secret: string,
): Promise<SignedIdentity | null> {
  if (!token || token.length > 256) {
    return null;
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    return null;
  }

  const [id, expiration, signature] = parts;

  const expiresAt = Number(expiration);

  if (
    !UUID_PATTERN.test(id) ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature)
  ) {
    return null;
  }

  const key = await importSigningKey(secret);

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature),
      encoder.encode(
        `${purpose}.${id}.${expiration}`,
      ),
    );

    return valid ? { id, expiresAt } : null;
  } catch {
    return null;
  }
}

// Read an exact cookie name.
export function readCookie(
  request: Request,
  name: string,
): string | null {
  const cookies =
    request.headers.get("Cookie") ?? "";

  const prefix = `${name}=`;

  const matches = cookies
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(prefix));

  if (matches.length !== 1) {
    return null;
  }

  return matches[0].slice(prefix.length);
}

// Build HttpOnly, SameSite cookies.
// HTTPS requests always receive Secure cookies.
export function createCookie(
  request: Request,
  name: string,
  value: string,
  maxAge: number,
): string {
  const secure =
    new URL(request.url).protocol === "https:";

  return [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

// Reject cross-origin state-changing requests.
export function validateOrigin(
  request: Request,
): void {
  const safeMethods = ["GET", "HEAD", "OPTIONS"];

  if (safeMethods.includes(request.method)) {
    return;
  }

  const origin = request.headers.get("Origin");
  const expectedOrigin = new URL(request.url).origin;

  if (origin !== expectedOrigin) {
    throw new SecurityError(
      403,
      "Request origin is not allowed.",
    );
  }

  const fetchSite =
    request.headers.get("Sec-Fetch-Site");

  if (fetchSite && fetchSite !== "same-origin") {
    throw new SecurityError(
      403,
      "Cross-origin requests are not allowed.",
    );
  }
}

// Read JSON incrementally so chunked requests cannot
// bypass the maximum request body size.
export async function readBoundedJson(
  request: Request,
): Promise<unknown> {
  const contentType =
    request.headers.get("Content-Type") ?? "";

  if (
    contentType.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    throw new SecurityError(
      415,
      "Content-Type must be application/json.",
    );
  }

  const declaredLength =
    request.headers.get("Content-Length");

  if (
    declaredLength !== null &&
    Number(declaredLength) > MAX_BODY_BYTES
  ) {
    throw new SecurityError(
      413,
      "Request body is too large.",
    );
  }

  if (!request.body) {
    throw new SecurityError(
      400,
      "Request body is required.",
    );
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder(
    "utf-8",
    { fatal: true },
  );

  let bytesRead = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      bytesRead += value.byteLength;

      if (bytesRead > MAX_BODY_BYTES) {
        await reader.cancel();

        throw new SecurityError(
          413,
          "Request body is too large.",
        );
      }

      text += decoder.decode(value, {
        stream: true,
      });
    }

    text += decoder.decode();

    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SecurityError) {
      throw error;
    }

    throw new SecurityError(
      400,
      "Invalid JSON request.",
    );
  } finally {
    reader.releaseLock();
  }
}

interface TurnstileResponse {
  success?: boolean;
  hostname?: string;
  action?: string;
}

const TEST_TURNSTILE_SECRET =
  "1x0000000000000000000000000000000AA";

// Verify every new investigation with Cloudflare Siteverify.
export async function verifyTurnstile(
  request: Request,
  token: unknown,
  secret: string,
): Promise<void> {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    token.length > 2048
  ) {
    throw new SecurityError(
      400,
      "Human verification is required.",
    );
  }

  if (!secret) {
    throw new SecurityError(
      503,
      "Human verification is unavailable.",
    );
  }

  const hostname = new URL(request.url).hostname;

  const localDevelopment =
    hostname === "localhost" ||
    hostname === "127.0.0.1";

  const usingTestKey =
    secret === TEST_TURNSTILE_SECRET;

  // Never accept the always-pass key on a public hostname.
  if (usingTestKey && !localDevelopment) {
    throw new SecurityError(
      503,
      "Invalid verification configuration.",
    );
  }

  const form = new URLSearchParams({
    secret,
    response: token,
  });

  const ip = request.headers.get(
    "CF-Connecting-IP",
  );

  if (ip) {
    form.set("remoteip", ip);
  }

  let result: TurnstileResponse;

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) {
      throw new Error("Siteverify unavailable");
    }

    result =
      await response.json() as TurnstileResponse;
  } catch {
    throw new SecurityError(
      503,
      "Human verification is temporarily unavailable.",
    );
  }

  if (result.success !== true) {
    throw new SecurityError(
      403,
      "Human verification failed. Please try again.",
    );
  }

  // Cloudflare test responses do not contain
  // the production hostname and action values.
  if (!usingTestKey) {
    if (
      result.hostname !== hostname ||
      result.action !== "start_investigation"
    ) {
      throw new SecurityError(
        403,
        "Invalid verification context.",
      );
    }
  }
}

// Produce a keyed identifier without storing raw IP addresses.
export async function hashRateLimitIdentity(
  value: string,
  secret: string,
): Promise<string> {
  const key = await importSigningKey(secret);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`rate-limit.${value}`),
  );

  return encodeBase64Url(
    new Uint8Array(signature),
  );
}