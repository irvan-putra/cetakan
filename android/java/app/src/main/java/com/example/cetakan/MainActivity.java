package com.example.cetakan;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

/** The whole demo: one screen, one line of text. Replace it with your app. */
public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TextView text = new TextView(this);
        text.setText("cetakan: Java, built with Gradle");
        setContentView(text);
    }
}
