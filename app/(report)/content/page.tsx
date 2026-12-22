import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentCreatorScreen } from "@/components/content-creator-view";
import { ReportSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Content Creator" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; day?: string | string[]; week?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <ContentCreatorScreen searchParams={searchParams} />
    </Suspense>
  );
}
