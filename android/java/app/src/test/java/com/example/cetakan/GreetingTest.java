package com.example.cetakan;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** A unit test, no device needed: it runs in CI on every change under android/. */
public class GreetingTest {
    @Test
    public void lineNamesTheTemplate() {
        assertTrue(Greeting.line().startsWith("cetakan:"));
    }

    @Test
    public void lineNamesTheLanguage() {
        assertEquals("cetakan: Java, built with Gradle", Greeting.line());
    }
}
