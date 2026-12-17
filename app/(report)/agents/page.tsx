import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportSkeleton } from "@/components/skeleton";
import { AgentsPage } from "@/components/views";

export const metadata: Metadata = { title: "Agents" };

export default function Page({ searchParams }: PageProps<"/agents">) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <AgentsPage searchParams={searchParams} />
    </Suspense>
  );
}
