import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authorize,
  credentialsMatch,
  dashboardUser,
  parseBasicAuth,
  safeEqual,
  safeNextPath,
  sessionToken,
} from "@/lib/auth";
import { normalizePrivateKey, readServiceAccount, safeSheetError } from "@/lib/data/sheet-errors";

describe("dashboard auth", () => {
  it("compares equal and unequal strings without throwing on length", () => {
    assert.equal(safeEqual("password", "password"), true);
    assert.equal(safeEqual("password", "password2"), false);
    assert.equal(safeEqual("a", "longer-secret"), false);
  });

  it("defaults the user to admin", () => {
    assert.equal(dashboardUser({}), "admin");
    assert.equal(dashboardUser({ DASHBOARD_USER: " owner " }), "owner");
  });

  it("denies production when the password is unset and allows local dev", () => {
    assert.equal(
      authorize({
        nodeEnv: "production",
        vercelEnv: "production",
        password: null,
        expectedUser: "admin",
        authorization: null,
        sessionCookie: null,
      }),
      "unconfigured",
    );
    assert.equal(
      authorize({
        nodeEnv: "development",
        vercelEnv: undefined,
        password: null,
        expectedUser: "admin",
        authorization: null,
        sessionCookie: null,
      }),
      "allow",
    );
  });

  it("accepts basic auth and a session cookie with a constant-time match", () => {
    const header = `Basic ${Buffer.from("admin:correct horse").toString("base64")}`;
    assert.deepEqual(parseBasicAuth(header), { user: "admin", password: "correct horse" });
    assert.equal(
      authorize({
        nodeEnv: "production",
        vercelEnv: "production",
        password: "correct horse",
        expectedUser: "admin",
        authorization: header,
        sessionCookie: null,
      }),
      "allow",
    );
    assert.equal(
      authorize({
        nodeEnv: "production",
        vercelEnv: "production",
        password: "correct horse",
        expectedUser: "admin",
        authorization: `Basic ${Buffer.from("admin:wrong").toString("base64")}`,
        sessionCookie: null,
      }),
      "challenge",
    );
    assert.equal(credentialsMatch("nope", "correct horse", "admin", "correct horse"), false);
    const cookie = sessionToken("correct horse", "admin");
    assert.equal(sessionToken("correct horse", "admin"), cookie);
    assert.equal(
      authorize({
        nodeEnv: "production",
        vercelEnv: undefined,
        password: "correct horse",
        expectedUser: "admin",
        authorization: null,
        sessionCookie: cookie,
      }),
      "allow",
    );
  });

  it("rejects open redirects", () => {
    assert.equal(safeNextPath("/agents?range=7d"), "/agents?range=7d");
    assert.equal(safeNextPath("//evil.example"), "/");
    assert.equal(safeNextPath("/%2F%2Fevil.example"), "/");
    assert.equal(safeNextPath("/login"), "/");
    assert.equal(safeNextPath("https://evil.example"), "/");
  });
});

describe("service account env", () => {
  it("reads a JSON key and a separate email plus private key", () => {
    const fromJson = readServiceAccount({
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        client_email: "fixture@example.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\\nFAKE\\n-----END PRIVATE KEY-----\\n",
      }),
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "ignored@example.com",
    });
    assert.equal(fromJson.email, "fixture@example.iam.gserviceaccount.com");
    assert.ok(fromJson.privateKey.includes("\nFAKE\n"));
    assert.equal(normalizePrivateKey('"line1\\nline2"'), "line1\nline2");
    const fromPair = readServiceAccount({
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "pair@example.iam.gserviceaccount.com",
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nPAIR\\n-----END PRIVATE KEY-----",
    });
    assert.equal(fromPair.email, "pair@example.iam.gserviceaccount.com");
    assert.match(fromPair.privateKey, /^-----BEGIN PRIVATE KEY-----\nPAIR\n/);
  });

  it("does not echo a private key in a public error", () => {
    const message = safeSheetError(new Error("-----BEGIN PRIVATE KEY-----FAKEKEYMATERIAL-----END PRIVATE KEY-----"));
    assert.equal(message.includes("FAKEKEYMATERIAL"), false);
    assert.match(safeSheetError(new Error("not-json{{{")), /not-json/);
  });
});
