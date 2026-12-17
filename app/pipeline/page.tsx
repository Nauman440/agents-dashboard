import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportSkeleton } from "@/components/skeleton";
import { PipelinePage } from "@/components/views";

export const metadata: Metadata = { title: "Pipeline" };

export default function Page({ searchParams }: PageProps<"/pipeline">) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <PipelinePage searchParams={searchParams} />
    </Suspense>
  );
}
