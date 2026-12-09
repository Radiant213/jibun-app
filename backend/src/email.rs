use lettre::{
    message::Mailbox,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

pub async fn send_otp_email(
    smtp_email: &str,
    smtp_app_password: &str,
    to_email: &str,
    otp_code: &str,
) -> Result<(), String> {
    if smtp_email.is_empty() || smtp_app_password.is_empty() {
        return Err("SMTP Gmail belum dikonfigurasi di .env".to_string());
    }

    let from_mailbox = Mailbox::new(
        Some("Jibun".to_string()),
        smtp_email.parse().map_err(|e| format!("SMTP_EMAIL tidak valid: {}", e))?,
    );
    let to_mailbox: Mailbox = to_email
        .parse()
        .map_err(|e| format!("Email tujuan tidak valid: {}", e))?;

    let email = Message::builder()
        .from(from_mailbox)
        .to(to_mailbox)
        .subject("Kode OTP Reset Password Jibun")
        .body(format!(
            "Halo,\n\nKode OTP untuk reset password akun Jibun kamu adalah:\n\n{}\n\nKode ini berlaku selama 15 menit.\nJika kamu tidak meminta reset password, abaikan email ini.",
            otp_code
        ))
        .map_err(|e| format!("Gagal menyusun email: {}", e))?;

    let creds = Credentials::new(smtp_email.to_string(), smtp_app_password.to_string());

    let mailer: AsyncSmtpTransport<Tokio1Executor> =
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay("smtp.gmail.com")
            .map_err(|e| format!("Gagal konfigurasi SMTP relay: {}", e))?
            .port(587)
            .credentials(creds)
            .build();

    mailer
        .send(email)
        .await
        .map_err(|e| format!("Gagal mengirim email via Gmail SMTP: {}", e))?;

    Ok(())
}
