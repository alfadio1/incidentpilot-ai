import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  SESSION_COOKIE,
  BROWSER_COOKIE,
  SESSION_TTL_SECONDS,
  MAX_BODY_BYTES,
  signIdentity,
  verifyIdentity,
  readCookie,
  createCookie,
  validateOrigin,
  readBoundedJson,
  hashRateLimitIdentity,
} from "../../worker/security";

const SECRET =
  "incidentpilot-test-secret-not-for-production";

const OTHER_SECRET =
  "different-test-secret-not-for-production";

const ID = "12345678-1234-4123-8123-123456789abc";

const URL = "https://incidentpilot.example/api/sessions";

afterEach(() => {
  vi.useRealTimers();
});

describe("Signed identities", () => {
  it("signs and verifies a valid session", async () => {
    const token = await signIdentity(
      ID,
      SESSION_COOKIE,
      SECRET,
      SESSION_TTL_SECONDS,
    );

    const identity = await verifyIdentity(
      token,
      SESSION_COOKIE,
      SECRET,
    );

    expect(identity?.id).toBe(ID);
  });

  it("rejects a modified identity", async () => {
    const token = await signIdentity(
      ID,
      SESSION_COOKIE,
      SECRET,
      60,
    );

    const tampered = token.replace(
      ID,
      "87654321-1234-4123-8123-123456789abc",
    );

    expect(
      await verifyIdentity(
        tampered,
        SESSION_COOKIE,
        SECRET,
      ),
    ).toBeNull();
  });

  it("rejects a different signing secret", async () => {
    const token = await signIdentity(
      ID,
      SESSION_COOKIE,
      SECRET,
      60,
    );

    expect(
      await verifyIdentity(
        token,
        SESSION_COOKIE,
        OTHER_SECRET,
      ),
    ).toBeNull();
  });

  it("prevents reuse across cookie purposes", async () => {
    const token = await signIdentity(
      ID,
      BROWSER_COOKIE,
      SECRET,
      60,
    );

    expect(
      await verifyIdentity(
        token,
        SESSION_COOKIE,
        SECRET,
      ),
    ).toBeNull();
  });

  it("rejects an expired identity", async () => {
    vi.useFakeTimers();

    vi.setSystemTime(
      new Date("2026-12-30T12:00:00Z"),
    );

    const token = await signIdentity(
      ID,
      SESSION_COOKIE,
      SECRET,
      60,
    );

    vi.setSystemTime(
      new Date("2026-12-30T12:01:01Z"),
    );

    expect(
      await verifyIdentity(
        token,
        SESSION_COOKIE,
        SECRET,
      ),
    ).toBeNull();
  });

  it.each([
    "",
    "invalid-token",
    "abc.def.ghi",
    ID,
  ])("rejects malformed token %s", async (token) => {
    expect(
      await verifyIdentity(
        token,
        SESSION_COOKIE,
        SECRET,
      ),
    ).toBeNull();
  });
});

describe("Cookie security", () => {
  it("reads the requested cookie", () => {
    const request = new Request(URL, {
      headers: {
        Cookie:
          "unrelated=value; incidentpilot_session=test-token",
      },
    });

    expect(
      readCookie(request, SESSION_COOKIE),
    ).toBe("test-token");
  });

  it("returns no identity when a cookie is absent", () => {
    expect(
      readCookie(new Request(URL), SESSION_COOKIE),
    ).toBeNull();
  });

  it("creates secure production cookies", () => {
    const cookie = createCookie(
      new Request(URL),
      SESSION_COOKIE,
      "test-token",
      SESSION_TTL_SECONDS,
    );

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=86400");
  });

  it("supports local HTTP development", () => {
    const cookie = createCookie(
      new Request("http://localhost:5173"),
      SESSION_COOKIE,
      "test-token",
      60,
    );

    expect(cookie).not.toContain("Secure");
    expect(cookie).toContain("HttpOnly");
  });
});

describe("Origin protection", () => {
  it("allows same-origin mutations", () => {
    const request = new Request(URL, {
      method: "POST",
      headers: {
        Origin: "https://incidentpilot.example",
        "Sec-Fetch-Site": "same-origin",
      },
    });

    expect(
      () => validateOrigin(request),
    ).not.toThrow();
  });

  it("rejects cross-origin mutations", () => {
    const request = new Request(URL, {
      method: "POST",
      headers: {
        Origin: "https://untrusted.example",
      },
    });

    expect(
      () => validateOrigin(request),
    ).toThrow();
  });

  it("rejects mutations without an origin", () => {
    const request = new Request(URL, {
      method: "POST",
    });

    expect(
      () => validateOrigin(request),
    ).toThrow();
  });

  it("allows ordinary GET requests", () => {
    expect(
      () => validateOrigin(new Request(URL)),
    ).not.toThrow();
  });
});

describe("Request body validation", () => {
  function jsonRequest(body: string) {
    return new Request(URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
    });
  }

  it("accepts valid JSON", async () => {
    const request = jsonRequest(
      JSON.stringify({ message: "test" }),
    );

    expect(
      await readBoundedJson(request),
    ).toEqual({ message: "test" });
  });

  it("rejects malformed JSON", async () => {
    await expect(
      readBoundedJson(jsonRequest("{invalid")),
    ).rejects.toMatchObject({
      status: 400,
    });
  });

  it("rejects oversized payloads", async () => {
    const request = jsonRequest(
      JSON.stringify({
        message: "a".repeat(MAX_BODY_BYTES + 1),
      }),
    );

    await expect(
      readBoundedJson(request),
    ).rejects.toMatchObject({
      status: 413,
    });
  });

  it("rejects unsupported content types", async () => {
    const request = new Request(URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
      },
      body: "test",
    });

    await expect(
      readBoundedJson(request),
    ).rejects.toMatchObject({
      status: 415,
    });
  });
});

describe("Rate limit identity hashing", () => {
  it("produces a deterministic hashed identity", async () => {
    const first = await hashRateLimitIdentity(
      "192.0.2.10",
      SECRET,
    );

    const second = await hashRateLimitIdentity(
      "192.0.2.10",
      SECRET,
    );

    expect(first).toBe(second);
    expect(first).not.toContain("192.0.2.10");
  });

  it("distinguishes different identities", async () => {
    const first = await hashRateLimitIdentity(
      "192.0.2.10",
      SECRET,
    );

    const second = await hashRateLimitIdentity(
      "192.0.2.11",
      SECRET,
    );

    expect(first).not.toBe(second);
  });
});