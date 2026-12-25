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

## Checks

```powershell
npm run build
```
