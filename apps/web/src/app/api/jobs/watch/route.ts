import { NextResponse, type NextRequest } from "next/server";
import { getWatchStatus, runJobWatch, saveWatch, watchOwnerPattern, watchSettingsSchema } from "@/lib/job-watch";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** The browser's own random ID. Its absence means the single watch of a request made by hand. */
function watchOwner(request: NextRequest): string | undefined {
  const owner = request.headers.get("x-mocklith-watch") ?? "";
  return owner === "" || watchOwnerPattern.test(owner) ? owner : undefined;
}

export async function GET(request: NextRequest) {
  const owner = watchOwner(request);
  if (owner === undefined) return NextResponse.json({ detail: "Unknown job alert." }, { status: 400, headers });
  try {
    return NextResponse.json(await getWatchStatus(owner), { headers });
  } catch {
    return NextResponse.json({ detail: "Could not open your job alert." }, { status: 500, headers });
  }
}

export async function PUT(request: NextRequest) {
  const owner = watchOwner(request);
  if (owner === undefined) return NextResponse.json({ detail: "Unknown job alert." }, { status: 400, headers });
  // Behind a proxy that adds HTTPS, this server sees another protocol and often another host.
  const origin = request.headers.get("origin") ?? "";
  const hosts = [request.headers.get("host"), request.headers.get("x-forwarded-host")];
  if (!URL.canParse(origin) || !hosts.includes(new URL(origin).host) || !request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ detail: "Open Mocklith to change your job alert." }, { status: 403, headers });
  }
  try {
    const body: unknown = await request.json();
    const settings = watchSettingsSchema.nullable().safeParse(body);
    if (!settings.success) return NextResponse.json({ detail: "Check the filters of your job alert." }, { status: 400, headers });
    await saveWatch(settings.data, owner);
    if (settings.data) void runJobWatch().catch(() => console.warn("Mocklith job watch could not start."));
    return NextResponse.json(await getWatchStatus(owner), { headers });
  } catch {
    return NextResponse.json({ detail: "Could not save your job alert." }, { status: 500, headers });
  }
}
