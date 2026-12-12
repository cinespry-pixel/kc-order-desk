# KC Order Desk & Customer Shop — Live Desktop (.exe) & Android (.apk) Guide

Both native shells use a **Hybrid Server-Driven Cloud Architecture**:
1. **Visual branding, banners, theme colors, section order, curated products, and checkout rules** live in **Admin → App & Store Builder** (`/app-studio`) and broadcast to every connected device in real time via Supabase Realtime (`kc-app-live`).
2. **Code updates** pushed to Vercel update all `.exe` and `.apk` installations automatically on launch with **zero reinstallations**.

## Option A: Instant Install Today (Zero Build Step — Works Immediately)
1. Open Chrome or Microsoft Edge on Windows (or Chrome on Android).
2. Visit:
   - **Admin Software:** `https://kc-order-desk.vercel.app`
   - **Customer App:** `https://kc-order-desk.vercel.app/shop`
3. Click **Install App** in Chrome/Edge's address bar (or "Add to Home Screen" on Android). Both install as standalone desktop/mobile apps.

## Option B: Automated One-Click Windows `.exe` & Android `.apk` Build via GitHub Actions
1. Open `https://github.com/cinespry-pixel/kc-order-desk/actions`.
2. Select **Build Windows (.exe) & Android (.apk) Live Shells**.
3. Click **Run workflow** (leave `cloud_url` as `https://kc-order-desk.vercel.app`).
4. When finished, download the artifacts:
   - `KC-Windows-Software-EXE` → contains `KC-Order-Desk-Admin-Setup.exe`, portable `.exe`, and `KC-Customer-Shop-Setup.exe`.
   - `KC-Android-APK-Apps` → contains `KC-Customer-Shop.apk` and `KC-Order-Desk-Admin.apk`.

## Option C: Local Desktop Build (Windows)
```bash
cd apps/desktop
npm install
npm run build:admin
npm run build:customer
```
Output installers appear inside `apps/desktop/dist-admin/` and `apps/desktop/dist-customer/`.
