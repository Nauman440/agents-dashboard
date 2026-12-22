import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportSkeleton } from "@/components/skeleton";
import { SocialQueueScreen } from "@/components/social-queue-view";

export const metadata: Metadata = { title: "Social Queue" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{
    stage?: string | string[];
    channel?: string | string[];
    niche?: string | string[];
    q?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <SocialQueueScreen searchParams={searchParams} />
    </Suspense>
  );
}
