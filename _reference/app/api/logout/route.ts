import { NextResponse } from "next/server";
import { COOKIE, USER_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const res = NextResponse.redirect(new URL("/login", req.url), 303);
  res.cookies.delete(COOKIE);
  res.cookies.delete(USER_COOKIE);
  return res;
}
