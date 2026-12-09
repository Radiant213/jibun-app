import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, USER_COOKIE, createSessionToken } from "@/lib/auth";
import { upsertGoogleUser } from "@/lib/users";

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", req.url));
  }

  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const rawState = url.searchParams.get("state") || "";
  const err = url.searchParams.get("error");
  if (err || !code) {
    return NextResponse.redirect(new URL("/login?error=oauth_cancelled", req.url));
  }

  const [state, encodedNext] = rawState.split(":");
  const expectedState = req.cookies.get("nadi_oauth_state")?.value;
  if (!state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL("/login?error=oauth_state", req.url));
  }

  const redirectUri = new URL("/api/auth/google/callback", req.url).toString();
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(new URL("/login?error=oauth_token", req.url));
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return NextResponse.redirect(new URL("/login?error=oauth_token", req.url));
  }

  const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) {
    return NextResponse.redirect(new URL("/login?error=oauth_user", req.url));
  }

  const profile = (await userRes.json()) as {
    name?: string;
    email?: string;
    picture?: string;
  };

  const allowedEmail = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  if (allowedEmail && profile.email?.toLowerCase() !== allowedEmail) {
    return NextResponse.redirect(new URL("/login?error=unauthorized_email", req.url));
  }

  const displayName = profile.name || profile.email || "Pengguna";
  const savedUser = upsertGoogleUser(displayName, profile.email || "", profile.picture || "");
  const maxAge = 60 * 60 * 24 * 30;
  const session = await createSessionToken(savedUser.name, maxAge, {
    id: savedUser.id,
    email: savedUser.email,
  });

  const nextPath = encodedNext ? decodeURIComponent(encodedNext) : "/";
  const safeNext = nextPath.startsWith("/") ? nextPath : "/";
  const res = NextResponse.redirect(new URL(safeNext, req.url));
  res.cookies.delete("nadi_oauth_state");

  res.cookies.set(COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });

  res.cookies.set(
    USER_COOKIE,
    JSON.stringify({ name: displayName, email: profile.email || "", picture: profile.picture || "" }),
    {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge,
    },
  );

  return res;
}
