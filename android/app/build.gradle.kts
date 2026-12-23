plugins {
    id("com.android.application")
}

val releaseStoreFile = providers.environmentVariable("EXAMBRO_RELEASE_STORE_FILE").orNull
val releaseStorePassword = providers.environmentVariable("EXAMBRO_RELEASE_STORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("EXAMBRO_RELEASE_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("EXAMBRO_RELEASE_KEY_PASSWORD").orNull
val releaseSigningConfigured = listOf(
    releaseStoreFile,
    releaseStorePassword,
    releaseKeyAlias,
    releaseKeyPassword,
).all { !it.isNullOrBlank() }

android {
    namespace = "id.sch.nesaka.exambro"
    compileSdk = 36

    defaultConfig {
        applicationId = "id.sch.nesaka.exambro"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "LMS_BASE_URL", "\"https://lms-nesaka.vercel.app\"")
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    if (releaseSigningConfigured) {
        signingConfigs {
            create("release") {
                storeFile = file(requireNotNull(releaseStoreFile))
                storePassword = requireNotNull(releaseStorePassword)
                keyAlias = requireNotNull(releaseKeyAlias)
                keyPassword = requireNotNull(releaseKeyPassword)
            }
        }
        buildTypes {
            getByName("release") {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
}
