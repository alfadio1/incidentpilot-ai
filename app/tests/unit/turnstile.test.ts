import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  verifyTurnstile,
} from "../../worker/security";

const SECRET = "synthetic-turnstile-secret";

const TEST_SECRET =
  "1x0000000000000000000000000000000AA";

const URL =
  "https://incidentpilot.example/api/sessions";

// Mock the external Turnstile verification service.
function mockVerification(response: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    Response.json(response),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

// Restore the original fetch after each test.
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Turnstile verification", () => {
  it("accepts a valid production challenge", async () => {
    const fetchMock = mockVerification({
      success: true,
      hostname: "incidentpilot.example",
      action: "start_investigation",
    });

    await verifyTurnstile(
      new Request(URL),
      "valid-token",
      SECRET,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    undefined,
    "",
    123,
    "a".repeat(2049),
  ])("rejects invalid challenge token %j", async (token) => {
    const fetchMock = mockVerification({
      success: true,
    });

    await expect(
      verifyTurnstile(
        new Request(URL),
        token,
        SECRET,
      ),
    ).rejects.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsuccessful verification", async () => {
    mockVerification({
      success: false,
      "error-codes": ["invalid-input-response"],
    });

    await expect(
      verifyTurnstile(
        new Request(URL),
        "invalid-token",
        SECRET,
      ),
    ).rejects.toThrow();
  });

  it("rejects a challenge from another hostname", async () => {
    mockVerification({
      success: true,
      hostname: "untrusted.example",
      action: "start_investigation",
    });

    await expect(
      verifyTurnstile(
        new Request(URL),
        "valid-token",
        SECRET,
      ),
    ).rejects.toThrow();
  });

  it("rejects a challenge for another action", async () => {
    mockVerification({
      success: true,
      hostname: "incidentpilot.example",
      action: "unrelated_action",
    });

    await expect(
      verifyTurnstile(
        new Request(URL),
        "valid-token",
        SECRET,
      ),
    ).rejects.toThrow();
  });

  it("rejects the development secret on a public hostname", async () => {
    const fetchMock = mockVerification({
      success: true,
    });

    await expect(
      verifyTurnstile(
        new Request(URL),
        "valid-token",
        TEST_SECRET,
      ),
    ).rejects.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("supports the official test secret on localhost", async () => {
    const fetchMock = mockVerification({
      success: true,
    });

    await verifyTurnstile(
      new Request("http://localhost:5173/api/sessions"),
      "test-token",
      TEST_SECRET,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed when verification is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(
        new Error("Network unavailable"),
      ),
    );

    await expect(
      verifyTurnstile(
        new Request(URL),
        "valid-token",
        SECRET,
      ),
    ).rejects.toThrow();
  });
});