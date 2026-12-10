package expo.modules.jibunshield

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class JibunBlockActivity : Activity() {
  companion object {
    const val EXTRA_BADGE = "jibun_block_badge"
    const val EXTRA_TITLE = "jibun_block_title"
    const val EXTRA_MESSAGE = "jibun_block_message"
  }

  private lateinit var badgeView: TextView
  private lateinit var titleView: TextView
  private lateinit var messageView: TextView

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    buildLayout()
    renderIntent(intent)
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    setIntent(intent)
    renderIntent(intent)
  }

  private fun renderIntent(intent: Intent?) {
    val badge = intent?.getStringExtra(EXTRA_BADGE) ?: "JIBUN SHIELD"
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "YouTube Dikunci"
    val message = intent?.getStringExtra(EXTRA_MESSAGE)
      ?: "Akses YouTube saat ini dibatasi oleh Jibun Shield."

    badgeView.text = badge
    titleView.text = title
    messageView.text = message
  }

  private fun buildLayout() {
    val density = resources.displayMetrics.density
    fun dp(value: Int): Int = (value * density).toInt()

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#121113"))
      setPadding(dp(24), dp(32), dp(24), dp(32))
    }

    val cardBg = GradientDrawable().apply {
      setColor(Color.parseColor("#1B191D"))
      cornerRadius = dp(20).toFloat()
      setStroke(dp(1), Color.parseColor("#2C2830"))
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      background = cardBg
      setPadding(dp(22), dp(26), dp(22), dp(24))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      )
    }

    val badgeBg = GradientDrawable().apply {
      setColor(Color.parseColor("#2BF0544F"))
      cornerRadius = dp(999).toFloat()
      setStroke(dp(1), Color.parseColor("#66F0544F"))
    }

    badgeView = TextView(this).apply {
      background = badgeBg
      setTextColor(Color.parseColor("#FFB703"))
      textSize = 11f
      setTypeface(null, Typeface.BOLD)
      letterSpacing = 0.08f
      gravity = Gravity.CENTER
      includeFontPadding = false
      setPadding(dp(14), dp(6), dp(14), dp(6))
    }
    card.addView(badgeView)

    titleView = TextView(this).apply {
      setTextColor(Color.parseColor("#F7F3EE"))
      textSize = 23f
      setTypeface(null, Typeface.BOLD)
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply { topMargin = dp(16) }
    }
    card.addView(titleView)

    messageView = TextView(this).apply {
      setTextColor(Color.parseColor("#C2B8AE"))
      textSize = 14f
      gravity = Gravity.CENTER
      setLineSpacing(dp(4).toFloat(), 1.0f)
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(10)
        bottomMargin = dp(24)
      }
    }
    card.addView(messageView)

    val primaryBg = GradientDrawable().apply {
      setColor(Color.parseColor("#F0544F"))
      cornerRadius = dp(14).toFloat()
    }
    val openJibunBtn = Button(this).apply {
      text = "Buka Jibun (Home Reset / Tugas)"
      isAllCaps = false
      background = primaryBg
      setTextColor(Color.WHITE)
      textSize = 14f
      setTypeface(null, Typeface.BOLD)
      includeFontPadding = false
      setPadding(dp(16), dp(12), dp(16), dp(12))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply { bottomMargin = dp(10) }
      setOnClickListener { openJibunApp() }
    }
    card.addView(openJibunBtn)

    val secondaryBg = GradientDrawable().apply {
      setColor(Color.parseColor("#242128"))
      cornerRadius = dp(14).toFloat()
      setStroke(dp(1), Color.parseColor("#3B3540"))
    }
    val homeBtn = Button(this).apply {
      text = "Keluar ke Home"
      isAllCaps = false
      background = secondaryBg
      setTextColor(Color.parseColor("#E6DFD8"))
      textSize = 14f
      setTypeface(null, Typeface.BOLD)
      includeFontPadding = false
      setPadding(dp(16), dp(12), dp(16), dp(12))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      )
      setOnClickListener { goHome() }
    }
    card.addView(homeBtn)

    root.addView(card)
    setContentView(root)
  }

  private fun openJibunApp() {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    if (launchIntent != null) {
      startActivity(launchIntent)
    }
    finish()
  }

  private fun goHome() {
    val homeIntent = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    startActivity(homeIntent)
    finish()
  }
}
