import { NextResponse, type NextRequest } from "next/server";
import { verifyEmailToken } from "@/lib/auth";
import { createUser } from "@/lib/users";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) {
    return NextResponse.redirect(new URL("/login?error=verify_invalid", req.url));
  }

  const data = await verifyEmailToken(token);
  if (!data) {
    return NextResponse.redirect(new URL("/login?error=verify_expired", req.url));
  }

  createUser(data.name, data.email, data.passwordHash, { isHashed: true, verified: true });
  return NextResponse.redirect(
    new URL(`/login?verified=1&email=${encodeURIComponent(data.email)}`, req.url),
  );
}
