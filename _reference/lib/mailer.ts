import nodemailer from "nodemailer";

export function isSmtpEnabled() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD);
}

export async function sendVerificationEmail(to: string, name: string, verifyUrl: string) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_APP_PASSWORD;
  if (!user || !pass) {
    throw new Error("SMTP_USER atau SMTP_APP_PASSWORD belum dikonfigurasi.");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"Nadi" <${user}>`,
    to,
    subject: "Verifikasi Akun Nadi Kamu",
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:460px;margin:0 auto;padding:24px;border-radius:20px;border:1px solid #f5dce6;background:#fff7fa;color:#2d142c;">
        <h2 style="margin:0 0 8px;color:#ec4899;">Halo, ${escapeHtml(name)}!</h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#5b4252;">
          Terima kasih sudah mendaftar di <strong>Nadi</strong>. Klik tombol di bawah ini untuk memverifikasi email dan mengaktifkan akunmu:
        </p>
        <a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:linear-gradient(90deg,#ec4899,#f59e0b);color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">
          Verifikasi Email
        </a>
        <p style="margin:20px 0 0;font-size:12px;color:#8a657b;">
          Link ini berlaku selama 24 jam. Jika kamu tidak merasa mendaftar, abaikan email ini.
        </p>
      </div>
    `,
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
}
