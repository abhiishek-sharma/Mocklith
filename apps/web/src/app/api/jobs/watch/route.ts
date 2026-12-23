import { NextResponse, type NextRequest } from "next/server";
import { getWatchStatus, runJobWatch, saveWatch, watchSettingsSchema } from "@/lib/job-watch";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    return NextResponse.json(await getWatchStatus(), { headers });
  } catch {
    return NextResponse.json({ detail: "Could not open job watch storage." }, { status: 500, headers });
  }
}

export async function PUT(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || origin !== `${request.nextUrl.protocol}//${host}` || !request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ detail: "Open Mocklith to update the job watch." }, { status: 403, headers });
  }
  try {
    const body: unknown = await request.json();
    const settings = watchSettingsSchema.nullable().safeParse(body);
    if (!settings.success) return NextResponse.json({ detail: "Check the job watch filters." }, { status: 400, headers });
    await saveWatch(settings.data);
    if (settings.data) void runJobWatch().catch(() => console.warn("Mocklith job watch could not start."));
    return NextResponse.json(await getWatchStatus(), { headers });
  } catch {
    return NextResponse.json({ detail: "Could not save the job watch." }, { status: 500, headers });
  }
}
