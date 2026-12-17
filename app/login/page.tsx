import type { Metadata } from "next";
import { Suspense } from "react";
import { login } from "@/app/login/actions";
import { dashboardPassword, isProductionEnv, safeNextPath } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; unconfigured?: string }>;
}) {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-sm text-muted">Loading sign in.</p>}>
      <LoginScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginScreen({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; unconfigured?: string }>;
}) {
  const params = await searchParams;
  const password = dashboardPassword(process.env);
  const next = safeNextPath(params.next);
  if (!password) {
    return (
      <main id="main" className="mx-auto flex min-h-[80vh] max-w-md items-center px-6">
        <section className="w-full rounded-2xl border border-line bg-surface p-6">
          <h1 className="font-display text-4xl tracking-tight">Agent Report</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            {isProductionEnv(process.env) || params.unconfigured
              ? "This dashboard is unavailable because DASHBOARD_PASSWORD is not set."
              : "No DASHBOARD_PASSWORD is set, so local development is open."}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main id="main" className="mx-auto flex min-h-[80vh] max-w-md items-center px-6">
      <section className="w-full rounded-2xl border border-line bg-surface p-6">
        <p className="text-xs font-medium tracking-[0.14em] text-muted uppercase">HVAC Digitals</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-muted">The report is private. Use the dashboard password.</p>
        {params.error ? (
          <p className="mt-4 text-sm text-bad" role="alert">
            Incorrect username or password.
          </p>
        ) : null}
        <form action={login} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <label className="block text-sm font-medium">
            Username
            <input
              name="username"
              autoComplete="username"
              required
              className="mt-1 w-full rounded-xl border border-line bg-bg px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="mt-1 w-full rounded-xl border border-line bg-bg px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            />
          </label>
          <button
            type="submit"
            className="rounded-full bg-ink px-4 py-2 text-sm text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
          >
            Sign in
          </button>
        </form>
      </section>
    </main>
  );
}
