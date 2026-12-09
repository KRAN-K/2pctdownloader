plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Set by the GitHub Actions build; local builds fall back to 1.
val appVersionCode = (System.getenv("APP_VERSION_CODE") ?: "1").toInt()
val appVersionName = System.getenv("APP_VERSION_NAME") ?: "1.0.0"
// Optional signing key (your own keystore, stored as a GitHub secret) so updates install over old versions.
val keystorePath: String? = System.getenv("KEYSTORE_PATH")
fun envOr(name: String, fallback: String): String = System.getenv(name)?.takeIf { it.isNotEmpty() } ?: fallback

android {
    namespace = "com.twopct.downloader"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.twopct.downloader"
        minSdk = 21
        targetSdk = 34
        versionCode = appVersionCode
        versionName = appVersionName
    }

    signingConfigs {
        if (keystorePath != null) {
            create("owner") {
                storeFile = file(keystorePath)
                storePassword = envOr("KEYSTORE_PASSWORD", "android")
                keyAlias = envOr("KEY_ALIAS", "androiddebugkey")
                keyPassword = envOr("KEY_PASSWORD", "android")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Without your keystore, fall back to the standard debug key (works, but a different build key can block in-place updates).
            signingConfig = if (keystorePath != null) signingConfigs.getByName("owner") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
