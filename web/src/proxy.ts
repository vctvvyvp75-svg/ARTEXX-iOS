import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";

const AUTH_PAGES = ["/login", "/setup"];

function hasValidDemoPassword(request: NextRequest, password: string) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Basic ")) return false;

  const credentials = Buffer.from(authorization.slice(6), "base64").toString("utf8");
  const separator = credentials.indexOf(":");
  if (separator < 0) return false;

  const supplied = Buffer.from(credentials.slice(separator + 1), "utf8");
  const expected = Buffer.from(password, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function proxy(request: NextRequest) {
  const demoMode = process.env.NEXT_PUBLIC_MOCK === "1";
  const demoPassword = process.env.DEMO_PASSWORD;

  if (demoMode && !demoPassword) {
    return new NextResponse("Demo password is not configured", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (demoPassword && !hasValidDemoPassword(request, demoPassword)) {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: {
        "Cache-Control": "no-store",
        "WWW-Authenticate": 'Basic realm="ARTEXX Demo", charset="UTF-8"',
      },
    });
  }

  // Mock demo：无真实登录，放行所有页面（客户端 auth 守卫也会放行）。
  if (demoMode) return NextResponse.next();

  const { pathname } = request.nextUrl;
  const token = request.cookies.get("artex_token")?.value;
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // 未登录 → 跳转登录页
  if (!token && !isAuthPage) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // 已登录时访问登录/初始化页 → 跳转主界面
  if (token && isAuthPage) {
    return NextResponse.redirect(new URL("/function/tasks", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/:path*"],
};
