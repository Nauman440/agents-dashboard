import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkedInOutreachScreen } from "@/components/linkedin-outreach-view";
import { ReportSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "LinkedIn Outreach" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    day?: string | string[];
    week?: string | string[];
    industry?: string | string[];
    status?: string | string[];
    q?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <LinkedInOutreachScreen searchParams={searchParams} />
    </Suspense>
  );
}
