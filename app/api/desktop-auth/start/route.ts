import { NextResponse } from "next/server";
import { getSafeDesktopCallbackUrl, isDesktopAuthState } from "../../../../lib/desktop-auth";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const state = requestUrl.searchParams.get("state") || "";
  if (!isDesktopAuthState(state)) {
    return NextResponse.json({ error: "Desktop sign-in could not be started." }, { status: 400 });
  }

  const callbackUrl = getSafeDesktopCallbackUrl(requestUrl.searchParams.get("callbackUrl"));
  const loginUrl = new URL("/desktop-login", requestUrl.origin);
  loginUrl.searchParams.set("state", state);
  loginUrl.searchParams.set("callbackUrl", callbackUrl);

  return NextResponse.redirect(loginUrl);
}
