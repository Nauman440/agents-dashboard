"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  credentialsMatch,
  dashboardPassword,
  dashboardUser,
  safeNextPath,
  sessionCookieOptions,
  sessionToken,
} from "@/lib/auth";

export async function login(formData: FormData): Promise<void> {
  const password = dashboardPassword(process.env);
  const user = dashboardUser(process.env);
  const next = safeNextPath(String(formData.get("next") ?? ""));
  if (!password) redirect("/");
  const submittedUser = String(formData.get("username") ?? "");
  const submittedPassword = String(formData.get("password") ?? "");
  if (!credentialsMatch(submittedUser, submittedPassword, user, password)) {
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionToken(password, user), sessionCookieOptions(process.env.NODE_ENV));
  redirect(next);
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { ...sessionCookieOptions(process.env.NODE_ENV), maxAge: 0 });
  redirect("/login");
}
