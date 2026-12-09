package com.example.cetakan

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** The whole demo: one screen, one line of text. Replace it with your app. */
class MainActivity : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        setContentView(TextView(this).apply { text = "cetakan: Kotlin, built with Gradle" })
    }
}
