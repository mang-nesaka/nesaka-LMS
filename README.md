This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Classroom assignments

After deploying a schema change that adds classroom relationships, run these commands against the intended database:

```bash
npm run db:push
npm run db:backfill-classrooms -- --dry-run
npm run db:backfill-classrooms
```

The backfill links students and homeroom teachers by their existing class names, and teachers by their existing teaching schedules. It reports unmatched names and duplicate homeroom assignments for review instead of guessing.

## Push notifications

Generate a VAPID key pair with `npx web-push generate-vapid-keys`, then configure these environment variables for local development and production:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY="..."
VAPID_PRIVATE_KEY="..."
VAPID_SUBJECT="mailto:admin@example.com"
```

Apply the Prisma schema change with `npm run db:push`. Users can then enable notifications from the dashboard on a supported browser. New assignments are pushed to enrolled students who enabled notifications. Push delivery requires HTTPS (localhost is supported for development).

## Nesaka Exambro (BYOD pilot)

The Android WebView app is in `android/`. It accepts a short-lived, one-use LMS launch ticket, redeems it into the existing student session, and restricts web navigation to the production LMS host `https://lms-nesaka.vercel.app`. The app requests Android screen pinning on launch and marks Android Back as an exam violation once the exam screen is open.

BYOD is not kiosk mode: students can exit screen pinning, and the app cannot fully block other apps, split-screen, screenshots by external devices, or a second device. A managed Device Owner/MDM deployment is required for enforceable kiosk restrictions.

CBT submissions require a server-created exam session and are accepted only until the exam duration expires, plus a 30-second network grace period. Answers are autosaved to the active session and restored when the student re-enters the exam.

Build a local debug APK with Java 17 and Android SDK Platform 36. Set `JAVA_HOME` to a Java 17 installation and `ANDROID_HOME` to your SDK directory (or use `android/local.properties`):

```powershell
cd android
.\gradlew.bat assembleDebug
```

Debug APKs are test-only. Release builds use environment variables and are signed only when all four release-signing variables are set:

```powershell
$env:EXAMBRO_RELEASE_STORE_FILE = "$env:USERPROFILE\Documents\Nesaka\keys\nesaka-exambro-release.jks"
$env:EXAMBRO_RELEASE_KEY_ALIAS = "nesaka-exambro"
$securePassword = Read-Host "Keystore password" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:EXAMBRO_RELEASE_STORE_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  $env:EXAMBRO_RELEASE_KEY_PASSWORD = $env:EXAMBRO_RELEASE_STORE_PASSWORD
  .\gradlew.bat assembleRelease
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
  Remove-Item Env:EXAMBRO_RELEASE_STORE_FILE, Env:EXAMBRO_RELEASE_STORE_PASSWORD, Env:EXAMBRO_RELEASE_KEY_ALIAS, Env:EXAMBRO_RELEASE_KEY_PASSWORD -ErrorAction SilentlyContinue
}
```

Keep the release keystore outside Git and back it up separately from its password. Only the release-signed APK should be placed at `public/downloads/nesaka-exambro.apk`; that file is tracked so deployments can serve it. Before production use:

1. Configure a private `EXAMBRO_APP_SECRET` in local/Vercel environment settings. Generate a high-entropy value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`; never commit it.
2. Apply the `ExamLaunchTicket` and `ExamSession.answers` Prisma schema changes to the intended production database with `npm run db:push`.
3. Build the signed release APK and place it at `public/downloads/nesaka-exambro.apk` for LMS download.

Do not deploy the LMS changes before the secret and schema are configured; the database schema push is a separate production operation and is intentionally not run by this project build.
