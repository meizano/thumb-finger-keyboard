plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.phalanxvr.legacy.quest"
    compileSdk = 34

    defaultConfig {
        // Distinct applicationId so PhalanxVR Legacy installs side-by-side with PhalanxXR on Meta Quest 2 & 3
        applicationId = "com.phalanxvr.legacy.quest"
        minSdk = 29 // Meta Quest 2 (Android 10) & Meta Quest 3 / 3S (Android 12+)
        targetSdk = 32 // Meta Horizon OS recommended targetSdk
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("PHALANX_LEGACY_KEYSTORE_FILE") ?: "../release.keystore"
            val ksFile = file(keystorePath)
            if (ksFile.exists()) {
                storeFile = ksFile
                storePassword = System.getenv("PHALANX_LEGACY_KEYSTORE_PASSWORD") ?: "phalanxvr2026"
                keyAlias = System.getenv("PHALANX_LEGACY_KEY_ALIAS") ?: "phalanxvr"
                keyPassword = System.getenv("PHALANX_LEGACY_KEY_PASSWORD") ?: "phalanxvr2026"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            val relConfig = signingConfigs.getByName("release")
            signingConfig = if (relConfig.storeFile != null) relConfig else signingConfigs.getByName("debug")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
