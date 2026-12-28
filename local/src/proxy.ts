import { NextResponse, type NextRequest } from "next/server";

// There is no login, so stop other websites open in your browser from changing data.
export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && URL.parse(origin)?.host !== request.headers.get("host")) {
    return new NextResponse("Blocked", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
