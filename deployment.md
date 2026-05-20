# 🚀 NEON BLITZ — App Store Deployment Guide

> Step-by-step guide to building and submitting NEON BLITZ to the Apple App Store using **Expo Application Services (EAS)**.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Apple Developer Account Setup](#apple-developer-account-setup)
3. [Configure EAS Build](#configure-eas-build)
4. [App Store Connect Setup](#app-store-connect-setup)
5. [Build for Production](#build-for-production)
6. [Submit to App Store](#submit-to-app-store)
7. [App Store Listing](#app-store-listing)
8. [TestFlight (Beta Testing)](#testflight-beta-testing)
9. [Post-Submission Checklist](#post-submission-checklist)
10. [Updating the App](#updating-the-app)

---

## Prerequisites

| Requirement | Details |
|---|---|
| Apple Developer Account | [developer.apple.com](https://developer.apple.com) — $99/year |
| Mac with Xcode | Xcode 15+ (for local signing) |
| EAS CLI | `npm install -g eas-cli` |
| Expo account | Free at [expo.dev](https://expo.dev) |
| Node.js | >= 18 |

### Install EAS CLI

```bash
npm install -g eas-cli
eas login
```

---

## Apple Developer Account Setup

### 1. Enroll in the Apple Developer Program
1. Go to [developer.apple.com/programs](https://developer.apple.com/programs)
2. Click **Enroll** and pay the $99/year fee
3. Wait for approval (usually within 48 hours)

### 2. Create an App Identifier
1. Go to [developer.apple.com/account](https://developer.apple.com/account)
2. Navigate to **Certificates, Identifiers & Profiles → Identifiers**
3. Click **+** → Select **App IDs** → Continue
4. Choose **App** type → Continue
5. Fill in:
   - **Description:** `NEON BLITZ`
   - **Bundle ID:** `com.yourname.neonblitz` *(use Explicit, not wildcard)*
6. Enable any required capabilities (none needed for this app)
7. Click **Continue → Register**

### 3. Note your Team ID
- Found at [developer.apple.com/account](https://developer.apple.com/account) under **Membership Details**
- Format: `XXXXXXXXXX` (10 characters)

---

## Configure EAS Build

### 1. Update `app.json`

Edit `/Users/darren/myproject/neon-blitz/app.json`:

```json
{
  "expo": {
    "name": "NEON BLITZ",
    "slug": "neon-blitz",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#0A0A0F"
    },
    "ios": {
      "bundleIdentifier": "com.yourname.neonblitz",
      "buildNumber": "1",
      "supportsTablet": false,
      "infoPlist": {
        "NSLocalNetworkUsageDescription": "NEON BLITZ uses your local network to connect with nearby players over WiFi.",
        "NSBonjourServices": ["_neonblitz._tcp"]
      }
    },
    "extra": {
      "eas": {
        "projectId": "YOUR_EAS_PROJECT_ID"
      }
    }
  }
}
```

> ⚠️ Replace `com.yourname.neonblitz` with your actual bundle ID and fill in `YOUR_EAS_PROJECT_ID` after running `eas init`.

### 2. Initialize EAS

```bash
cd /Users/darren/myproject/neon-blitz
eas init
```

This creates an EAS project and populates `extra.eas.projectId` in `app.json`.

### 3. Create `eas.json`

```bash
eas build:configure
```

Or create manually at `/Users/darren/myproject/neon-blitz/eas.json`:

```json
{
  "cli": {
    "version": ">= 5.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": {
        "simulator": true
      }
    },
    "preview": {
      "distribution": "internal",
      "ios": {
        "simulator": false
      }
    },
    "production": {
      "autoIncrement": true,
      "ios": {
        "enterpriseProvisioning": "adhoc"
      }
    }
  },
  "submit": {
    "production": {
      "ios": {
        "appleId": "your-apple-id@email.com",
        "ascAppId": "YOUR_APP_STORE_CONNECT_APP_ID",
        "appleTeamId": "YOUR_TEAM_ID"
      }
    }
  }
}
```

> Replace the placeholder values with your actual Apple credentials.

---

## App Store Connect Setup

### 1. Create the App Record
1. Go to [appstoreconnect.apple.com](https://appstoreconnect.apple.com)
2. Click **My Apps → +** (top left) → **New App**
3. Fill in:
   - **Platforms:** iOS
   - **Name:** `NEON BLITZ`
   - **Primary Language:** English
   - **Bundle ID:** Select `com.yourname.neonblitz` (from your identifiers)
   - **SKU:** `neon-blitz-001` (any unique string)
4. Click **Create**

### 2. Note the App ID
- Found in the app's **General → App Information** page
- Format: a 10-digit number (e.g., `1234567890`)
- Add this to `eas.json` as `ascAppId`

---

## Build for Production

### Option A — EAS Cloud Build (Recommended)
No Mac required — builds happen on Expo's servers.

```bash
cd /Users/darren/myproject/neon-blitz

# Build for App Store
eas build --platform ios --profile production
```

- EAS will ask to set up credentials automatically — choose **Yes**
- EAS handles provisioning profiles and signing certificates
- Build takes ~10–15 minutes
- Download link provided when complete

### Option B — Local Build (requires Mac + Xcode)

```bash
# Build locally
eas build --platform ios --profile production --local
```

### Verify the Build
After the build completes:
```bash
# List recent builds
eas build:list
```

---

## Submit to App Store

### Option A — EAS Submit (Recommended)

```bash
eas submit --platform ios --profile production
```

EAS will automatically upload the latest production `.ipa` to App Store Connect.

### Option B — Manual via Transporter
1. Download the `.ipa` from the EAS dashboard
2. Open **Transporter** (free on Mac App Store)
3. Drag the `.ipa` into Transporter
4. Click **Deliver**

### Option C — Xcode Organizer
1. Open Xcode → **Window → Organizer**
2. Select your archive → **Distribute App**
3. Choose **App Store Connect → Upload**

---

## App Store Listing

Fill in the following in **App Store Connect → Your App → App Store** tab:

### Required Fields

| Field | Recommended Content |
|---|---|
| **App Name** | NEON BLITZ |
| **Subtitle** | LAN Arena Shooter |
| **Description** | See template below |
| **Keywords** | multiplayer, LAN, shooter, arcade, neon, local, party game, arena |
| **Support URL** | Your website or GitHub repo |
| **Privacy Policy URL** | Required — see note below |

### Description Template

```
⚡ NEON BLITZ — The ultimate local multiplayer arena shooter!

Challenge your friends on the same WiFi network in fast-paced neon combat. 
Up to 8 players battle it out in a glowing cyberpunk arena.

HOW TO PLAY:
• One player hosts the game — others join using the host's IP address
• Pick your neon color and enter your nickname
• Use the virtual joystick to move and the fire button to shoot
• 3 lives per round — last player standing wins!
• Track kills and wins across multiple rounds

FEATURES:
✦ Up to 8 players on local WiFi — no internet required
✦ Neon / cyberpunk visual theme
✦ Session leaderboard tracking kills and wins
✦ Fast rounds — perfect for quick play sessions

Perfect for parties, school breaks, or hanging out with mates.
No accounts, no ads, no internet — just pure local multiplayer fun.
```

### Screenshots Required
Apple requires screenshots for these device sizes:

| Device | Size |
|---|---|
| iPhone 6.9" (iPhone 16 Pro Max) | 1320 × 2868 px |
| iPhone 6.5" (iPhone 11 Pro Max) | 1242 × 2688 px |
| iPad Pro 12.9" (if supporting iPad) | 2048 × 2732 px |

**Tip:** Use the iOS Simulator to capture screenshots:
```bash
# Launch on simulator
npx expo start --ios
# Use Cmd+S in Simulator to take a screenshot
```

### App Icon
- Required: `1024 × 1024 px` PNG (no alpha/transparency)
- Place at `assets/icon.png`
- Suggested: Dark background (`#0A0A0F`) with a neon lightning bolt or ship

### Privacy Policy
Apple requires a privacy policy URL. Since NEON BLITZ collects no user data:
- Create a simple page or GitHub Gist stating: *"NEON BLITZ does not collect, store, or transmit any personal data. All gameplay occurs on your local network."*

---

## TestFlight (Beta Testing)

Test with real users before public release.

### Internal Testing (up to 100 testers, instant approval)
1. In App Store Connect → **TestFlight → Internal Testing**
2. Add testers by Apple ID email
3. They install **TestFlight** app and accept the invite

### External Testing (up to 10,000 testers, requires Beta App Review ~1-3 days)
1. In App Store Connect → **TestFlight → External Groups**
2. Create a group → Add build → Submit for Beta Review
3. Share the public TestFlight link

### Distribute via EAS for TestFlight
```bash
# Build and submit directly to TestFlight
eas build --platform ios --profile production
eas submit --platform ios --profile production
```

---

## Post-Submission Checklist

Before submitting for App Review, verify:

- [ ] App name and bundle ID match App Store Connect
- [ ] Version and build number set in `app.json`
- [ ] `NSLocalNetworkUsageDescription` in `infoPlist` (required for LAN access)
- [ ] App icon is 1024×1024 PNG with no transparency
- [ ] At least one screenshot per required device size uploaded
- [ ] Privacy policy URL filled in
- [ ] Age rating set (likely **4+** or **9+** for this game)
- [ ] App description and keywords filled in
- [ ] Support URL provided
- [ ] Tested on a real iOS device (not just simulator)
- [ ] All rounds and screens work end-to-end
- [ ] No crashes on launch

### Submit for Review
1. In App Store Connect → **App Store → Prepare for Submission**
2. Complete all required fields
3. Click **Add for Review** → **Submit to App Review**

Review typically takes **24–48 hours**.

---

## Updating the App

When releasing an update:

1. Increment version in `app.json`:
```json
{
  "expo": {
    "version": "1.1.0",
    "ios": {
      "buildNumber": "2"
    }
  }
}
```

2. Build and submit:
```bash
eas build --platform ios --profile production
eas submit --platform ios --profile production
```

3. In App Store Connect → **+Version** → fill in **What's New** → Submit for Review

### OTA Updates (no App Review needed)
For JS-only changes (no native code changes), use Expo Updates:
```bash
eas update --branch production --message "Fix bug in lobby screen"
```

> ⚠️ OTA updates are limited to JavaScript changes. Any native module additions require a full rebuild and App Store resubmission.

---

## Useful Links

| Resource | URL |
|---|---|
| Apple Developer Portal | [developer.apple.com](https://developer.apple.com) |
| App Store Connect | [appstoreconnect.apple.com](https://appstoreconnect.apple.com) |
| EAS Build Docs | [docs.expo.dev/build/introduction](https://docs.expo.dev/build/introduction) |
| EAS Submit Docs | [docs.expo.dev/submit/introduction](https://docs.expo.dev/submit/introduction) |
| Expo Updates (OTA) | [docs.expo.dev/eas-update/introduction](https://docs.expo.dev/eas-update/introduction) |
| TestFlight Guide | [developer.apple.com/testflight](https://developer.apple.com/testflight) |
| App Review Guidelines | [developer.apple.com/app-store/review/guidelines](https://developer.apple.com/app-store/review/guidelines) |

---

*For development and testing setup, see [README.md](./README.md).*
