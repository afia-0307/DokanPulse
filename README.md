DokanPulse

SME Operations Command Center built for Meghna Craft & Supply (Dhaka, Bangladesh) as part of the PUPC Hackathon.DokanPulse brings cash flow, inventory, pricing, sales leads, and bilingual customer complaint triage into one role-based dashboard backed by Supabase and deployed on Vercel/Netlify.

Core Modules

Cash Flow & Invoices — Track invoices, overdue balances, partial/full payments, and monthly cash runway alerts.

Inventory & Reorder Alerts — Monitor stock levels, reorder thresholds, and an append-only inventory movement ledger.

Pricing & Break-Even Calculator — Model unit cost, fixed costs, selling price, break-even units, and target profit scenarios before updating catalog prices.

Sales & Leads CRM — Manage pipeline stages (NEW → WON / LOST), follow-up reminders, and 1-click conversion from won leads to draft invoices.

Customer Complaint Desk — Bilingual (English & Bangla) message triage with priority scoring, draft replies, and refund credit note issuance.

Tech Stack

Frontend: React, Vite, Tailwind CSS

Backend / Database / Auth: Supabase (PostgreSQL, Row-Level Security, Atomic RPCs, Auth)

AI / Scaffolding: Google Antigravity

Deployment: Vercel / Netlify

Demo / Judge Test Accounts

All 4 role-based accounts are pre-configured so judges can test permissions across the app (admin, manager, staff, viewer).

Role

Name

Email

Password

Permissions Summary

admin

Sanjida Akter Afia

sanjidaakterafia0307@gmail.com

123456

Full access (settings, catalog pricing, credit notes, demo reset)

manager

sajiaakter1795

sajiaakter1795@gmail.com

123456

Operations management, delete records, resolve critical complaints, update pricing

staff

sazid0102

sazid0102@gmail.com

123456

Create/update invoices, stock, leads, and draft replies

viewer

MHB

bappy@mahmudulhb.me

123456

Read-only access (default role for new signups)

Note: These credentials are for hackathon demo/testing only.

Local Setup

Clone the repository

git clone https://github.com/afia-0307/DokanPulse.git
cd DokanPulse

Install dependencies

npm install

Configure environment variablesCreate a .env file in the root directory based on .env.example:

VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_APP_NAME=DokanPulse
VITE_DEFAULT_CURRENCY=BDT
VITE_DEFAULT_USD_RATE=120

Database setup (Supabase)

Run supabase/dokanpulse_complete.sql in the Supabase SQL Editor to create tables, RLS policies, RPC functions, and the Meghna Craft & Supply demo seed.

(Optional for demos) Disable Confirm email under Authentication → Sign In / Providers → Email so test signups do not hit rate limits.

Run the app

npm run dev

Security & Architecture Highlights

Default-Deny RBAC: Row-Level Security (RLS) is enabled on every table. New signups default to viewer via the handle_new_user() trigger.

Atomic Cross-Module RPCs: Invoice payments, stock deductions, lead-to-invoice conversions, and credit notes run inside PostgreSQL transactions with audit logging.

No Secrets in Client: Only public VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are exposed to the browser.

Team

Repository: afia-0307/DokanPulse