import { NextResponse, type NextRequest } from "next/server";

// On your own computer there is no login. Online, set APP_PASSWORD so strangers cannot open your data.
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password && process.env.RENDER) {
    return new NextResponse("Set APP_PASSWORD in Render > Environment, then redeploy.", { status: 503 });
  }
  if (password && !matches(request.headers.get("authorization"), password)) {
    return new NextResponse("Password needed", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Shelf"' } });
  }
  // Stop other websites open in your browser from changing data.
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && URL.parse(origin)?.host !== request.headers.get("host")) {
    return new NextResponse("Blocked", { status: 403 });
  }
  return NextResponse.next();
}

// The browser asks for a user name and password. Any user name works.
function matches(header: string | null, password: string) {
  if (!header?.startsWith("Basic ")) return false;
  const decoded = Buffer.from(header.slice(6), "base64").toString();
  return decoded.slice(decoded.indexOf(":") + 1) === password;
}

export const config = { matcher: "/((?!api/health|_next/static|favicon.ico).*)" };
