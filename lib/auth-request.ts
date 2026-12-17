import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, authorize, dashboardPassword, dashboardUser } from "@/lib/auth";

export async function assertRequestAuth(): Promise<void> {
  const decision = authorize({
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
    password: dashboardPassword(process.env),
    expectedUser: dashboardUser(process.env),
    authorization: (await headers()).get("authorization"),
    sessionCookie: (await cookies()).get(SESSION_COOKIE)?.value ?? null,
  });
  if (decision === "allow") return;
  redirect(decision === "unconfigured" ? "/login?unconfigured=1" : "/login");
}
