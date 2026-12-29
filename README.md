# DokanPulse — SME Operations Command Center

> **Meghna Craft & Supply** (Fictional Dhaka SME Demo · Default Currency `৳ BDT` · `1 USD = 120 BDT`)
>
> Built strictly with **React (Vite, JavaScript/JSX — zero TypeScript)** + **Tailwind CSS** (semantic CSS custom properties) + **Supabase (Postgres, Auth, RBAC/RLS, Atomic RPCs, Realtime)** + **Recharts** + **Vitest**.

---

## Quick Start (Local Runbook)

```bash
cd dokanpulse
npm install
npm test          # Run Vitest unit test suite
npm run build     # Verify production Vite bundle
npm run dev       # Start local dev server
```

### Connecting Supabase (Optional — Demo Mode works out of the box)

1. Create a new Supabase project.
2. Open **SQL Editor** and run **one file**: [`supabase/dokanpulse_complete.sql`](supabase/dokanpulse_complete.sql)
   *(Or run sequentially: `001_schema.sql` → `002_rls_policies.sql` → `003_rpc_functions.sql` → `seed.sql`.)*
3. Copy `.env.example` to `.env` and fill in your public project URL and anon key:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLIC_ANON_KEY
   ```
4. Restart `npm run dev`. New sign-ups automatically receive the least-privilege `viewer` role (default-deny RBAC). Promote your own test user to `admin` via Supabase Table Editor (`profiles.role = 'admin'`).

---

## Answers to All 5 Hackathon Questions (With Exact Worked Examples Matching Live Seed Data)

### 1. Cash Flow & Late Payments — *"Customers Pay Late"*
- **Financial Consequence**: When cash sits trapped in overdue invoices, the shop cannot cover fixed monthly obligations (Rent `৳18,000` + Salaries `৳22,000` + Suppliers `৳15,000` = `৳55,000`), creating an immediate **`৳13,000` cash shortfall** against `৳42,000` cash on hand.
- **How DokanPulse Solves It**: Automated status engine (`PAID` / `OVERDUE` / `PARTIAL` / `PENDING`), aging buckets (`0–30`, `31–60`, `61–90`, `90+`), credit-limit alerts, VAT/discount line items, atomic `record_invoice_payment` RPC with one-time `stock_deducted` safeguard, and 4-tone reminder composer.
- **Exact Seeded Worked Example**:
  - `INV-101`: `৳5,000` (overdue), `INV-102`: `৳7,000` (overdue), `INV-103`: `৳3,000` (paid).
  - Initial KPI strip: **Total Owed `৳12,000`**, **Overdue `৳12,000`**, **Paid `৳3,000`**.
  - Paying `৳2,000` on `INV-101` drops Total Owed to **`৳10,000`**, raises Paid to **`৳5,000`**, and keeps `INV-101` **`OVERDUE`**.

### 2. Inventory & Stockouts — *"Stock Runs Out"*
- **Financial Consequence**: Unnoticed stockouts lose immediate counter sales and push buyers to competitors, while over-ordering drains cash flow.
- **How DokanPulse Solves It**: Auto-status engine (`OUT_OF_STOCK` / `REORDER` / `OK`), horizontal fill bars with vertical threshold markers, Suggested Reorder Qty & Estimated Restock Cost banner, append-only `inventory_movements` ledger, and atomic negative-stock blocking.
- **Exact Seeded Worked Example**:
  - `Notebooks` (`qty 8`, `threshold 15` → **REORDER**), `Pens` (`qty 64`, `threshold 20` → **OK**), `Folders` (`qty 41`, `threshold 15` → **OK**).
  - Summary: **3 tracked, 1 needs reorder (`Notebooks`), 2 healthy**.
  - Attempting to sell **10 Notebooks** is **cleanly blocked**, and stock stays **8**.

### 3. Pricing & Margin Traps — *"Sales Do Not Cover Costs"*
- **Financial Consequence**: A busy shop can lose money every single day if unit contribution margin is too thin to recover fixed costs.
- **How DokanPulse Solves It**: Pure break-even engine with strict `selling_price <= unit_cost` guard (never returns `Infinity` or `NaN`), interactive Recharts Revenue vs. Total Cost graph with shaded Loss/Profit zones, What-If sensitivity sliders (Unit Cost −20% to +50%, Fixed Cost changes, Target Profit), and 1-click **"Apply Price to Inventory"**.
- **Exact Seeded Worked Example**:
  - Unit Cost `৳50`, Fixed Costs `৳10,000`, Selling Price `৳60`, Expected Units `97` → **Revenue `৳5,820`**, **Total Cost `৳14,850`**, **Net Loss `−৳9,030`**, **Break-Even `1,000` units**.
  - Repricing to **`৳100`** drops Break-Even to **`200` units** (`৳20,000` equilibrium).

### 4. Lost Sales Follow-Ups — *"Leads Are Forgotten"*
- **Financial Consequence**: Interested Facebook, phone, and walk-in buyers vanish when follow-ups are kept only in chat history or memory.
- **How DokanPulse Solves It**: Active leads are auto-flagged **`FOLLOW_UP_DUE`** when `next_follow_up_date <= today` OR `days_since_contact >= 3`, with Revenue at Risk KPI, Tone Composer templates, and 1-click **"Convert to Draft Invoice"**.
- **Exact Seeded Worked Example**:
  - `Lead A` (due today), `Lead B` (5 days since contact), `Lead C` (contacted today, due +4 days) → **Total 3, Follow Up Today 2, Contacted 1**.
  - Clicking **Mark Contacted Today** on `Lead A` flips counts to **1 due / 2 contacted**.

### 5. Buried Customer Complaints — *"Complaints Are Missed"*
- **Financial Consequence**: Urgent damaged-item or unanswered messages buried between routine hours questions spark public negative reviews and churn.
- **How DokanPulse Solves It**: 100% offline zero-key weighted triage (`triageEngine.js`) supporting **English, বাংলা, and Banglish** with negation handling, expandable **"Why Flagged?"** Explainable Triage Inspector, editable Draft Replies, manager lock on resolving `CRITICAL` complaints, and 1-click **"Issue Refund Credit Note"**. Optional server-side LLM hook lives in `supabase/functions/triage-message/index.js`.
- **Exact Seeded Worked Example**:
  - `"What time do you open?"` → **`QUESTION`**
  - `"My order arrived broken."` → **`COMPLAINT`** (`Damaged Item` + editable Draft Reply)
  - `"Great service, thanks!"` → **`PRAISE`**
  - `"আমার অর্ডারটা ভাঙা এসেছে, কেউ রিপ্লাই দেয় না কেন?"` → **`COMPLAINT` (`CRITICAL`)**

---

## Security & RBAC

- **Default Deny**: Missing or inactive `profiles` rows never grant access or admin privileges.
- **4 Roles**: `admin`, `manager`, `staff`, `viewer` enforced in both UI route/action guards and Postgres RLS policies (`supabase/migrations/002_rls_policies.sql`).
- **Formula-Safe CSV Export**: Prefixes leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters with `'`.
- **Strictly Fictional Seed Data**: Zero real PII, zero committed secrets, safe `.env.example`, strict `.gitignore`.

## AI-Assistance Disclosure & Credits

- Built with AI-assisted coding and reviewed against all Unified Master PRD requirements, formulas, and security controls.
- Open-source packages: React, Vite, React Router, Tailwind CSS, Recharts, Lucide React, Supabase JS, Vitest, ESLint.
# DokanPulse
