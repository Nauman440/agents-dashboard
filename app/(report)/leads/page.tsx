import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadsScreen } from "@/components/leads-view";
import { ReportSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Leads" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    niche?: string | string[];
    sort?: string | string[];
    q?: string | string[];
    status?: string | string[];
    state?: string | string[];
    added?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <LeadsScreen searchParams={searchParams} />
    </Suspense>
  );
}
