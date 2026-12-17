import type { Metadata } from "next";
import { Figtree, Fraunces, IBM_Plex_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";
import { NavFallback, NavLinks } from "@/components/nav-links";
import { RangeFallback, RangeTabs } from "@/components/range-tabs";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";

const sans = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const display = Fraunces({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-fraunces" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex" });

export const metadata: Metadata = {
  title: {
    default: "Agent Report",
    template: "%s · Agent Report",
  },
  description: "Performance report for the HVAC Digitals and Morosoft agent team.",
};

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-mark text-sm font-semibold text-mark-ink">
        HD
      </span>
      {compact ? (
        <span className="font-display text-lg leading-none">Agent Report</span>
      ) : (
        <span>
          <span className="block font-display text-lg leading-none">Agent Report</span>
          <span className="mt-1 block text-xs text-muted">HVAC Digitals</span>
        </span>
      )}
    </Link>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-bg font-sans text-ink antialiased lg:h-screen lg:overflow-hidden">
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
          >
            Skip to content
          </a>
          <div className="h-1 bg-mark" />
          <div className="lg:grid lg:h-[calc(100vh-0.25rem)] lg:grid-cols-[15.5rem_minmax(0,1fr)]">
            <aside className="hidden border-r border-line bg-sidebar px-4 py-6 lg:flex lg:h-full lg:flex-col lg:overflow-y-auto">
              <Brand />
              <div className="mt-8">
                <Suspense fallback={<NavFallback orientation="col" />}>
                  <NavLinks orientation="col" />
                </Suspense>
              </div>
              <p className="mt-auto pt-8 text-xs leading-5 text-muted">
                HVAC Digitals
                <br />
                Morosoft · Nauman
              </p>
            </aside>
            <div className="min-w-0 lg:h-full lg:overflow-y-auto">
              <header className="sticky top-0 z-30 border-b border-line bg-bg">
                <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
                  <div className="lg:hidden">
                    <Brand compact />
                  </div>
                  <div className="hidden sm:block">
                    <Suspense fallback={<RangeFallback />}>
                      <RangeTabs />
                    </Suspense>
                  </div>
                  <div className="ml-auto">
                    <ThemeToggle />
                  </div>
                </div>
                <div className="px-4 pb-3 sm:hidden">
                  <Suspense fallback={<RangeFallback />}>
                    <RangeTabs />
                  </Suspense>
                </div>
                <div className="border-t border-line px-4 py-2 lg:hidden">
                  <Suspense fallback={<NavFallback orientation="row" />}>
                    <NavLinks orientation="row" />
                  </Suspense>
                </div>
              </header>
              <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
                {children}
              </main>
              <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-muted sm:px-6 lg:px-8">
                Times are US Central. Built for the HVAC Digitals and Morosoft agent team.
              </footer>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
