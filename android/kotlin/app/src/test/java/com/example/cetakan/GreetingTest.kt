package com.example.cetakan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** A unit test, no device needed: it runs in CI on every change under android/. */
class GreetingTest {
    @Test
    fun lineNamesTheTemplate() {
        assertTrue(Greeting.line().startsWith("cetakan:"))
    }

    @Test
    fun lineNamesTheLanguage() {
        assertEquals("cetakan: Kotlin, built with Gradle", Greeting.line())
    }
}
