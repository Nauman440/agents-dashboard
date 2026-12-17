import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "dashboard_session";

const SESSION_MESSAGE = "agents-dashboard-session-v1";

export type AuthDecision = "allow" | "unconfigured" | "challenge";

export function safeEqual(left: string, right: string): boolean {
  const a = createHash("sha256").update(left, "utf8").digest();
  const b = createHash("sha256").update(right, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function dashboardUser(env: Record<string, string | undefined>): string {
  const value = env.DASHBOARD_USER?.trim();
  return value ? value : "admin";
}

export function dashboardPassword(env: Record<string, string | undefined>): string | null {
  const value = env.DASHBOARD_PASSWORD?.trim();
  return value ? value : null;
}

export function isProductionEnv(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}

export function sessionToken(password: string, user: string): string {
  return createHmac("sha256", password).update(`${SESSION_MESSAGE}\n${user}`).digest("hex");
}

export function sessionCookieOptions(nodeEnv: string | undefined) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: nodeEnv === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  };
}

export function parseBasicAuth(header: string | null): { user: string; password: string } | null {
  if (!header) return null;
  const match = /^Basic\s+(\S+)$/i.exec(header.trim());
  if (!match) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const split = decoded.indexOf(":");
  if (split < 0) return null;
  return { user: decoded.slice(0, split), password: decoded.slice(split + 1) };
}

export function credentialsMatch(
  user: string,
  password: string,
  expectedUser: string,
  expectedPassword: string,
): boolean {
  const userOk = safeEqual(user, expectedUser);
  const passOk = safeEqual(password, expectedPassword);
  return userOk && passOk;
}

export function authorize(input: {
  nodeEnv: string | undefined;
  vercelEnv: string | undefined;
  password: string | null;
  expectedUser: string;
  authorization: string | null;
  sessionCookie: string | null;
}): AuthDecision {
  const production = input.nodeEnv === "production" || input.vercelEnv === "production";
  if (!input.password) return production ? "unconfigured" : "allow";

  const basic = parseBasicAuth(input.authorization);
  if (basic && credentialsMatch(basic.user, basic.password, input.expectedUser, input.password)) {
    return "allow";
  }

  const expectedCookie = sessionToken(input.password, input.expectedUser);
  if (input.sessionCookie && safeEqual(input.sessionCookie, expectedCookie)) return "allow";
  return "challenge";
}

export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return "/";
  }
  if (decoded.length > 200) return "/";
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.startsWith("/\\")) return "/";
  if (decoded.startsWith("/login")) return "/";
  if (decoded.includes("\\") || /[\u0000-\u001f]/.test(decoded)) return "/";
  return decoded;
}
