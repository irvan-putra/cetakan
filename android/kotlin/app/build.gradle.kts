plugins {
    id("com.android.application")
    jacoco
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.example.cetakan"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.example.cetakan"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildTypes {
        debug {
            // JaCoCo measures only a covered run: without this AGP writes no exec file and the
            // coverage tasks are skipped, so the gate would verify nothing at all.
            enableUnitTestCoverage = true
        }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
jacoco { toolVersion = "0.8.16" }

// The measured classes are the app's own, from the compile output. Generated classes (R,
// BuildConfig) are written by the build, not this repo, so they are the only ones left out.
val appClasses =
    fileTree(layout.buildDirectory.dir("tmp/kotlin-classes/debug")) {
        include("com/example/cetakan/**")
        exclude("**/R.class", "**/R\$*.class", "**/BuildConfig.class")
        // The demo Activity is the sample this template hands over - its own comment says
        // "Replace it with your app" - so a copy deletes it and it is not counted here.
        // APP-CONVENTIONS.md says the same, so nobody reads the gate as covering a screen
        // the template does not own.
        exclude("**/MainActivity*.class")
    }

val coverageExec =
    layout.buildDirectory.file(
        "outputs/unit_test_code_coverage/debugUnitTest/testDebugUnitTest.exec"
    )

tasks.register<JacocoReport>("jacocoTestReport") {
    dependsOn("testDebugUnitTest")
    classDirectories.setFrom(appClasses)
    sourceDirectories.setFrom(files("src/main/java"))
    executionData.setFrom(coverageExec)
    reports {
        xml.required.set(true)
        html.required.set(true)
        csv.required.set(true)
    }
}

// The gate: every line and every branch of the app's own code, no exclusions and no ignore list.
// Defined before the suite reaches it, so the gap shows in a build rather than in a terminal.
tasks.register<JacocoCoverageVerification>("jacocoTestCoverageVerification") {
    dependsOn("testDebugUnitTest")
    classDirectories.setFrom(appClasses)
    sourceDirectories.setFrom(files("src/main/java"))
    executionData.setFrom(coverageExec)
    violationRules {
        rule {
            limit {
                counter = "LINE"
                value = "COVEREDRATIO"
                minimum = "1.0".toBigDecimal()
            }
            limit {
                counter = "BRANCH"
                value = "COVEREDRATIO"
                minimum = "1.0".toBigDecimal()
            }
        }
    }
}
