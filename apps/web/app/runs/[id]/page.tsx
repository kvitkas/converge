import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/report-view";
import { CorruptReportError, getReport, ReportNotFoundError, SAMPLE_RUN_ID } from "@/lib/reports";

interface PageProps { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: id === SAMPLE_RUN_ID ? "Checkout conflict report" : `Run ${id}` };
}

export default async function RunPage({ params }: PageProps) {
  const { id } = await params;
  try {
    const report = await getReport(id);
    return <ReportView report={report} sample={id === SAMPLE_RUN_ID} />;
  } catch (error) {
    if (error instanceof ReportNotFoundError) notFound();
    if (error instanceof CorruptReportError) throw error;
    throw new Error("The report could not be loaded.");
  }
}
