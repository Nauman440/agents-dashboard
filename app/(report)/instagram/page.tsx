import type { Metadata } from "next";
import { Suspense } from "react";
import { InstagramGrowthScreen } from "@/components/instagram-growth-view";
import { ReportSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Instagram Growth" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    day?: string | string[];
    week?: string | string[];
    status?: string | string[];
    state?: string | string[];
    q?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <InstagramGrowthScreen searchParams={searchParams} />
    </Suspense>
  );
}
