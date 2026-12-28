# Finora

A responsive personal-finance interface built with React, TypeScript, Vite, and Recharts.

## Run locally

```powershell
npm install
npm run dev
```

New users create a local account with an email and 4-digit PIN; existing users log in with the same details. Each email has a separate workspace, and logging out keeps its data on this device for the next login. Existing profiles created by older versions can set a PIN to reopen their saved workspace. The app starts with a clearly labeled demo workspace for new accounts. Users can add, edit, search, filter, and delete transactions; manage category budgets, savings goals, and recurring bills; change appearance and alert preferences; view in-app bill/budget notifications; view cash-flow charts; and export filtered transactions to CSV. A recurring bill stays on its current due date until marked paid. Missed bills remain overdue; once marked paid, the occurrence moves to the separate Bill history page, accessible from Bills & subscriptions, and the same bill advances according to its weekly, monthly, quarterly, yearly, or custom month interval. Marking an occurrence paid records an expense locally; it does not make a payment. Profile, settings, and finance data persist in this browser's local storage. On the first finance-data change, unchanged sample records are removed. A saved legacy Paisa data key is migrated the next time data is saved.

## Data and security status

This repository currently runs in **local demo mode**. Email/PIN sign-in is only a local browser gate: there is no server-side identity verification, Supabase connection, cloud sync, receipt upload, AI service, bank connection, or automated bill payment in the frontend. Account records and finance data are stored in browser local storage, which is not secure storage; do not enter sensitive financial records or reuse a banking PIN. The PIN is stored as a salted PBKDF2 verifier, but this does not make local data safe from someone with access to the browser or device. Demo entries are sample data and are not linked to any real account.

The migration in `supabase/migrations` is a PostgreSQL/Supabase starting point with per-user RLS policies and audit records. It is not applied or connected to this UI. Before using real financial data, configure and test Supabase Auth, storage policies, server-side API validation, database backups, and a production client integration. Keep privileged keys on the server; never store bank passwords, UPI PINs, OTPs, or CVVs.

## Install on Android

Open Finora over HTTPS in Chrome on Android. After the page has loaded, open Chrome's menu and choose **Install app** or **Add to Home screen**. Finora includes a web app manifest and service worker and launches in standalone app mode after installation. The install page must be the deployed HTTPS URL; `localhost` is the only local URL that supports this in testing.

## Encrypted backups

Open **Settings → Backup & restore** to download or restore a full backup of finance records, profile and photo, preferences, and notification state. Backups are encrypted in the browser with AES-GCM using a passphrase-derived key; the passphrase is never stored, and restoring replaces local data only after confirmation. Keep both the backup file and its passphrase safe—Finora cannot recover a forgotten passphrase.

## Checks

```powershell
npm run build
```

## Deploy to GitHub Pages

The `main` branch workflow builds the app and deploys the `dist` directory. In the repository settings, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. Subsequent pushes to `main` deploy automatically; the workflow can also be started manually from the Actions tab.
