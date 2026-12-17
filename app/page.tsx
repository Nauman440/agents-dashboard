import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportSkeleton } from "@/components/skeleton";
import { OverviewPage } from "@/components/views";

export const metadata: Metadata = { title: "Overview" };

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <OverviewPage searchParams={searchParams} />
    </Suspense>
  );
}
