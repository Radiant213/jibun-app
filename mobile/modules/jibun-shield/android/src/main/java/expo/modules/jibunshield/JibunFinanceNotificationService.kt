package expo.modules.jibunshield

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

class JibunFinanceNotificationService : NotificationListenerService() {
  companion object {
    private val TARGET_PACKAGES = mapOf(
      "com.shopee.id" to "Shopee",
      "com.shopeepay.id" to "ShopeePay",
      "com.gojek.gopay" to "GoPay",
      "com.gojek.app" to "Gojek",
      "ovo.id" to "OVO",
      "id.dana" to "DANA",
      "id.co.bankbkemobile.digitalbank" to "SeaBank",
      "com.bca.mybca.omni.android" to "myBCA"
    )

    private val PROMO_KEYWORDS = listOf(
      "promo",
      "voucher",
      "diskon",
      "cashback",
      "klaim",
      "menunggu",
      "gratis",
      "undian",
      "bonus",
      "flash sale",
      "koin",
      "serbu",
      "penawaran",
      "hadiah",
      "spesial",
      "beli sekarang",
      "cicilan",
      "limit",
      "pinjam",
      "paylater tersedia",
      "%"
    )
    private val YUK_WORD_REGEX = Regex("\\byuk\\b")

    private val CONFIRM_KEYWORDS = listOf(
      "berhasil",
      "diterima",
      "transfer",
      "pembayaran",
      "dibayar",
      "transaksi",
      "qris",
      "top up",
      "isi saldo berhasil",
      "terkirim",
      "debet",
      "debit",
      "kredit",
      "mutasi",
      "masuk sebesar",
      "keluar sebesar",
      "pembelian",
      "tarik tunai"
    )

    private val INCOME_KEYWORDS = listOf(
      "diterima",
      "masuk",
      "kredit",
      "top up berhasil",
      "isi saldo berhasil",
      "transfer masuk"
    )

    private val RUPIAH_REGEX = Regex("rp\\.?\\s*([0-9][0-9.,]{2,})", RegexOption.IGNORE_CASE)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    try {
      if (sbn == null) return
      val pkg = sbn.packageName ?: return
      val sourceApp = TARGET_PACKAGES[pkg] ?: return

      val notif = sbn.notification ?: return
      if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

      val extras = notif.extras ?: return
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
      val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
      val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
      val body = if (bigText.isNotEmpty()) bigText else shortText

      if (title.isEmpty() && body.isEmpty()) return

      val combined = "$title $body".trim().lowercase(Locale.ROOT)

      // 1. Smart Anti-Promo Filter: tolak langsung notifikasi promosi / clickbait.
      if (PROMO_KEYWORDS.any { combined.contains(it) } || YUK_WORD_REGEX.containsMatchIn(combined)) {
        return
      }

      // 2. Wajib mengandung minimal 1 kata konfirmasi transaksi nyata.
      if (CONFIRM_KEYWORDS.none { combined.contains(it) }) {
        return
      }

      // 3. Wajib mengandung nominal Rupiah valid > 0.
      val match = RUPIAH_REGEX.find(combined) ?: return
      val amount = parseRupiahAmount(match.groupValues[1])
      if (amount <= 0L) return

      // 4. Deduplikasi dalam jendela 60 detik berdasarkan (package + amount + title).
      val fingerprint = "$pkg|$amount|${title.lowercase(Locale.ROOT)}"
      if (ShieldStore.isDuplicateFinanceNotification(this, fingerprint, 60_000L)) {
        return
      }

      val txType = if (INCOME_KEYWORDS.any { combined.contains(it) }) "income" else "expense"
      val suggestedCategory = guessCategory(txType, combined, sourceApp)
      val cleanNote = buildNote(sourceApp, title, body)

      val item = JSONObject().apply {
        put("id", UUID.randomUUID().toString())
        put("sourceApp", sourceApp)
        put("packageName", pkg)
        put("txType", txType)
        put("amount", amount)
        put("suggestedCategory", suggestedCategory)
        put("note", cleanNote)
        put("title", title)
        put("detectedAt", System.currentTimeMillis())
      }

      ShieldStore.enqueuePendingTransaction(this, item)
    } catch (_: Exception) {
      // Hindari crash background listener jika format notifikasi pihak ketiga tidak standar.
    }
  }

  private fun parseRupiahAmount(rawInput: String): Long {
    var s = rawInput.trim().trimEnd('.', ',')
    if (s.isEmpty()) return 0L

    // Hilangkan desimal sen di akhir (mis. "25.000,00" atau "25,000.00") tanpa memotong pemisah ribuan ".000".
    s = when {
      Regex(",\\d{1,2}$").containsMatchIn(s) -> s.replace(Regex(",\\d{1,2}$"), "")
      Regex("\\.\\d{2}$").containsMatchIn(s) -> s.replace(Regex("\\.\\d{2}$"), "")
      else -> s
    }

    val digitsOnly = s.replace(".", "").replace(",", "")
    val parsed = digitsOnly.toLongOrNull() ?: return 0L
    return if (parsed in 1L..9_999_999_999L) parsed else 0L
  }

  private fun guessCategory(txType: String, combined: String, sourceApp: String): String {
    if (txType == "income") {
      return when {
        combined.contains("gaji") || combined.contains("proyek") -> "Gaji / Proyek"
        combined.contains("bonus") -> "Bonus"
        else -> "Lainnya"
      }
    }

    return when {
      combined.contains("gofood") ||
        combined.contains("shopeefood") ||
        combined.contains("grabfood") ||
        combined.contains("makan") ||
        combined.contains("kopi") ||
        combined.contains("restoran") ||
        combined.contains("qris") -> "Makan & Minum"
      combined.contains("goride") ||
        combined.contains("gocar") ||
        combined.contains("transport") ||
        combined.contains("bensin") ||
        combined.contains("parkir") ||
        combined.contains("tol") -> "Transportasi"
      combined.contains("pulsa") ||
        combined.contains("kuota") ||
        combined.contains("paket data") ||
        combined.contains("pln") ||
        combined.contains("listrik") ||
        combined.contains("tagihan") -> "Tagihan & Kuota"
      sourceApp == "Shopee" ||
        combined.contains("tokopedia") ||
        combined.contains("indomaret") ||
        combined.contains("alfamart") ||
        combined.contains("belanja") -> "Belanja"
      else -> "Lainnya"
    }
  }

  private fun buildNote(sourceApp: String, title: String, body: String): String {
    val raw = when {
      title.isNotEmpty() && body.isNotEmpty() -> "$sourceApp · $title: $body"
      body.isNotEmpty() -> "$sourceApp · $body"
      else -> "$sourceApp · $title"
    }.replace(Regex("\\s+"), " ").trim()

    return if (raw.length > 140) raw.take(137) + "..." else raw
  }
}
