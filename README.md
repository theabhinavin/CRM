# Spartan CRM

Spartan India ke sales aur service teams ke liye React 19, TypeScript, Vite 8 aur Tailwind CSS v4 ka demo. Lead se quotation, order, collection aur AMC tak ka flow Indian sample data ke saath explore kar sakte hain.

## Local setup

Node.js 24 par verify kiya gaya hai. Project root se commands run karein.

```sh
npm install --no-save --no-package-lock esbuild@0.28.2
node --import tsx server.ts
```

[localhost:3000](http://localhost:3000) kholein. Existing Express process UI aur API dono serve karta hai. Vite 8.4.4 ke saath manifest ka esbuild 0.25 peer conflict deta hai, isliye upar compatible version local install hota hai. Repo mein Bun lockfile bhi hai.

Live Spartan AI ke liye optional server-side `GEMINI_API_KEY` ko local `.env` mein rakhein. Key ko commit na karein. `GET /api/health` mein `hasAiProviderKey` check kar sakte hain. Normal demo screens key ke bina khulti hain.

## Five-minute demo

1. **Division** — Super Admin ya Company Management se header mein All Divisions, Construction Machinery aur Fire Evacuation Lifts switch karein. Dashboard sales KPIs, Leads, Machinery, Quotations aur Orders compare karein. Baaki roles ko dono individual choices milti hain. Existing division labels retain kiye hain. Missing labels ke liye product category, model aur lead requirement use hote hain.
2. **Quotation** — Fire Evacuation Lifts choose karke Sales Executive role mein Quotations → Lift / Hoist Parameter Calculator kholein. Height, floors, kg capacity, shafts aur optional materials choose karein. Stainless lining ₹85,000 aur reinforced doors ₹48,000 per shaft add karte hain. Apply Price to Quote se shafts quantity ban jaati hai. Erection installation field mein alag aata hai. Discount ke baad freight aur installation par bhi 18% GST lagta hai. Division terms preview aur print mein milti hain.
3. **Contract approval** — SFL 150 aur L&T select/type karein. Locked unit rate ₹35,20,000 hai. Badge par click karke rate apply karein. ₹1 upar ya neeche enter karke Request Manager Approval karein. Sales Manager ya Super Admin se wahi pending quote open karke Approve Quote dabayein. Pending quote order mein convert nahi hota. Existing discount rules bhi apply hote hain. Tata Projects, Kalpataru aur J. Kumar ke model-specific examples bhi hain.
4. **Lead screening** — All Divisions mein Leads → IndiaMART Pre-Screening kholein. Fresh demo mein 6 enquiries hain. Reason dekh kar Move to Pipeline ya Dismiss as Junk choose karein. Screening rule-based hai. Sales Executive ke Mumbai demo profile se Tata Projects enter karne par Noida owner ka warning banner milta hai. HQ locks frontend demo controls hain.
5. **Payment aur installation** — Super Admin se Orders mein outstanding order par Simulate Tally Payment Update kholein. Partial aadha pending balance, Paid poora balance aur Overdue zero receipt post karta hai. Bell mein order number, client aur amount check karein. Fire Lift order par Site Survey se Handover & AMC tak koi step click karein. Project milestone aur existing order fulfillment status alag hain.
6. **Team** — Dealers & Team → Daily Activity & Leaderboard mein five reps ko monthly achievement ke hisaab se compare karein. On Track ke liye sample threshold 80% achievement aur maximum 4 pending follow-ups hai. Daily bars 6 sites, 25 calls aur 10 pending follow-ups ke scale par hain.

Rates, capacity estimates aur commercial terms demo examples hain. Live pricing, engineering sizing aur actual Tally integration ke liye use na karein.

## Module map

| Area | Existing views aur actions |
| --- | --- |
| Sales | Dashboard filters, Leads assignment/duplicate checks/follow-ups, Customer 360° history, Machinery catalogue aur schematics, Quotations preview/print, Orders aur receipts |
| Intelligence | AI Call Intel mein recordings, transcript aur analysis. Spartan AI mein sales summary, lead search, customer history, agent performance, service alerts, follow-up creation aur navigation tools |
| Operations | Service Tickets aur SLA, Machines & AMC renewal, Spare Parts inventory, Dealers & Team roster |
| Reporting aur access | Reports CSV exports, Customer Portal, Roles & Audit |

9 role presets hain — `super_admin`, `management`, `branch_manager`, `sales_manager`, `sales_executive`, `service_manager`, `service_technician`, `dealer`, `customer`. Role switcher demo persona choose karta hai. Production authentication aur tenant isolation separate work hain.

## Data aur boundaries

- `src/App.tsx` bootstrap aur division filtering handle karta hai. `src/lib/demo.ts` three extra screening records, two additional contracts aur payment alert details add karta hai. `src/components/` mein demo UI hai. Barlow, Plus Jakarta Sans aur JetBrains Mono styles `src/index.css` mein hain.
- Existing Express routes `server.ts` mein hain. `GET /api/bootstrap` initial state deta hai. `server/seedData.ts` se first run par `data/spartan_crm.json` banta hai. `server/store.ts` memory cache aur temporary file rename use karta hai. Generated data ko Git mein stage na karein.
- Move to Pipeline, quote approvals aur demo Tally vouchers existing APIs se **local demo store change karte hain**. Real IndiaMART ya Tally ko kuch send nahi hota. Testing ke liye fresh demo data use karein.
- `POST /api/integrations/tally/sync` assigned agent ID ke saath notification banata hai. Bell existing shared demo feed hai. UI Log Payment par session receipt dikhti hai. Direct external `PATCH /api/orders/:id` ke liye naya server notification hook add nahi hua hai.
- Fire milestones aur dismissed extra samples browser local storage mein hain. Manual receipt history tab session mein rehti hai. Leaderboard fixed sample snapshot hai. Server seed reset browser state ko clear nahi karta.
- AI endpoints `/api/ai/assistant`, `/api/ai/analyze-call` aur `/api/ai/tts` existing provider configuration use karte hain. Demo mein sensitive customer data enter na karein.

## Verification

```sh
npm run lint
node --import tsx --test src/lib/crmLogic.test.ts
npm run build
NODE_ENV=production npm start
```

Last command Bash ke liye hai. Pehle dev process stop karein. Logic suite mein GST, INR, duplicates, CSV, catalogue filters, IndiaMART screening, lift sizing aur rate contracts cover hote hain. UI walkthrough ke liye upar ke demo steps use karein.
