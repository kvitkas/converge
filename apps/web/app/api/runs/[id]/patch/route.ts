import { NextResponse } from "next/server";
import { CorruptReportError, getReport, ReportNotFoundError } from "@/lib/reports";

interface RouteContext { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  try {
    const report = await getReport(id);
    if (!report.repair.patch) return NextResponse.json({ error: "This run has no repair patch." }, { status: 404 });
    return new NextResponse(report.repair.patch, {
      headers: {
        "Content-Type": "text/x-diff; charset=utf-8",
        "Content-Disposition": `attachment; filename="converge-${report.id}-repair.patch"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    if (error instanceof ReportNotFoundError) return NextResponse.json({ error: "Run not found." }, { status: 404 });
    if (error instanceof CorruptReportError) return NextResponse.json({ error: "The saved run is corrupt." }, { status: 422 });
    return NextResponse.json({ error: "The patch could not be loaded." }, { status: 500 });
  }
}
