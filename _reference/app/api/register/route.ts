import { NextResponse } from "next/server";
import { createVerifyToken } from "@/lib/auth";
import { isSmtpEnabled, sendVerificationEmail } from "@/lib/mailer";
import { createUser, findUserByEmailOrName, hashPassword } from "@/lib/users";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    password?: string;
  };

  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!name || !email || !email.includes("@")) {
    return NextResponse.json({ ok: false, error: "Nama dan email valid wajib diisi." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ ok: false, error: "Password minimal 6 karakter." }, { status: 400 });
  }

  const existing = findUserByEmailOrName(email);
  if (existing && existing.verified) {
    return NextResponse.json({ ok: false, error: "Email sudah terdaftar. Silakan masuk." }, { status: 409 });
  }

  const passwordHash = hashPassword(password);
  const smtpReady = isSmtpEnabled();

  if (smtpReady) {
    createUser(name, email, passwordHash, { isHashed: true, verified: false });
    const token = await createVerifyToken({ name, email, passwordHash });
    const verifyUrl = new URL(`/api/auth/verify?token=${encodeURIComponent(token)}`, req.url).toString();
    try {
      await sendVerificationEmail(email, name, verifyUrl);
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Gagal mengirim email verifikasi." },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, needsVerification: true, email });
  }

  // Jika SMTP belum diisi di .env, langsung aktifkan akun
  const created = createUser(name, email, passwordHash, { isHashed: true, verified: true });
  if (!created.ok) {
    return NextResponse.json({ ok: false, error: created.error }, { status: 409 });
  }
  return NextResponse.json({ ok: true, needsVerification: false, email });
}
