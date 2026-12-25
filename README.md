# Finora

A responsive personal-finance interface built with React, TypeScript, Vite, and Recharts.

## Run locally

```powershell
npm install
npm run dev
```

First-time users create a local profile, then enter the dashboard. The app starts with a clearly labeled demo workspace when no prior finance data is present. Users can add, edit, search, filter, and delete transactions; manage category budgets, savings goals, and bills; change appearance and alert preferences; view in-app bill/budget notifications; view cash-flow charts; and export filtered transactions to CSV. Profile, settings, and finance data persist in this browser's local storage. On the first finance-data change, unchanged sample records are removed. A saved legacy Paisa data key is migrated the next time data is saved.

## Data and security status

This repository currently runs in **local demo mode**. There is no sign-in, Supabase connection, cloud sync, receipt upload, AI service, bank connection, or automated bill payment in the frontend. Demo entries are sample data and are not linked to any real account. Do not enter sensitive financial records into a shared or public browser.

The migration in `supabase/migrations` is a PostgreSQL/Supabase starting point with per-user RLS policies and audit records. It is not applied or connected to this UI. Before using real financial data, configure and test Supabase Auth, storage policies, server-side API validation, database backups, and a production client integration. Keep privileged keys on the server; never store bank passwords, UPI PINs, OTPs, or CVVs.

## Encrypted backups

Open **Settings → Backup & restore** to download or restore a full backup of finance records, profile and photo, preferences, and notification state. Backups are encrypted in the browser with AES-GCM using a passphrase-derived key; the passphrase is never stored, and restoring replaces local data only after confirmation. Keep both the backup file and its passphrase safe—Finora cannot recover a forgotten passphrase.

## Checks

```powershell
npm run build
```

## Deploy to GitHub Pages

The `main` branch workflow builds the app and deploys the `dist` directory. In the repository settings, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. Subsequent pushes to `main` deploy automatically; the workflow can also be started manually from the Actions tab.
