

# Rename "Projects" to "AI Credits" — Full Implementation

## Summary
Update all cost constants, plan quotas, UI text, webhook welcome bonuses, and database values. The generate button will show exact AI credit costs, deductions will use the new values, and plan purchases/top-ups will grant correct amounts.

---

## 1. Update Cost Constants — `src/lib/project-costs.ts`

| Field | Old | New |
|---|---|---|
| simple_lp | 1 | 5 |
| detailed_lp | 2 | 8 |
| advanced_lp | 3 | 10 |
| ad_image | 1 | 3 |
| video_10 | 2 | 10 |
| video_15 | 3 | 15 |
| video_20 | 3 | 15 |
| video_30 | 5 | 30 |
| video_40 | 6 | 35 |
| video_45 | 8 | 40 |
| video_50 | 7 | 35 |
| video_60 | 9 | 45 |
| ai_edit | 1 | 1 |

Update `FAIR_USAGE_TABLE` costs accordingly, rename unit labels to "AI credit(s)".

Update `PLAN_QUOTAS`: starter→15, seller→80, growth→160, agency→400.

Rename all doc comments from "projects" to "AI credits".

## 2. Update Edge Function — `supabase/functions/activate-free-lp/index.ts`

- `getLpProjectCost`: simple→5, detailed→8, advanced→10
- `getVideoProjectCost`: ≥45→40, ≥30→30, default→15
- Ad image cost: 1→3
- Error messages: "projects" → "AI credits"

## 3. UI Text Rename (all "projects" → "AI credits")

| File | Changes |
|---|---|
| `ProjectQuotaBadge.tsx` | "projects left" → "AI credits left", icon FolderKanban → Sparkles |
| `Dashboard.tsx` DraftGenerateButton | unit text "project/projects" → "AI credit(s)", retry button text too |
| `Dashboard.tsx` error messages | "مشاريع" → "رصيد AI", "projects" → "AI credits" |
| `CompareFeatures.tsx` | "Projects / month" → "AI Credits / month", values ['15','80','160','400'], "1 project" → "1 AI credit" |
| `BuyCredits.tsx` | "projects" → "AI credits", `PROJECTS_PER_DOLLAR` → label rename |
| `Pricing.tsx` | "projects left" → "AI credits left" |
| `AdminUsers.tsx` | "Project Quota" → "AI Credits" in headers/dialogs |
| `NewProject.tsx` | error messages rename |
| `AdImageIntakeForm.tsx` | unit label rename |
| `RefundPolicy.tsx` | "Project Quota" → "AI Credits" |

## 4. Database Updates (via insert tool)

- Update `pricing_plans` quotas:
  - Starter: quota_projects = 15
  - Seller: quota_projects = 80  
  - Growth: quota_projects = 160
  - Agency Elite: quota_projects = 400
  - test_dodopayments: quota_projects = 5

- Migrate existing user balances: `UPDATE profiles SET quota_projects = quota_projects * 5 WHERE quota_projects > 0`

## 5. Welcome Bonus in Webhooks (1→5)

Update `p_amount: 1` to `p_amount: 5` and description text in:
- `dodo-webhook/index.ts`
- `stripe-webhook/index.ts`
- `whop-webhook/index.ts`
- `paddle-webhook/index.ts`
- `fastspring-webhook/index.ts`

## 6. Deploy Updated Edge Functions

Deploy `activate-free-lp` and all 5 webhook functions after changes.

---

## Key Guarantees

- **Generate button**: Shows exact AI credits (e.g., "Generate Now (5 AI credits)") via `getProjectCostForFlow` which reads from updated `PROJECT_COSTS`
- **Deduction**: `activate-free-lp` edge function uses updated cost functions matching frontend values
- **Plan purchase**: Webhooks read `quota_projects` from `pricing_plans` table (which we update to 15/80/160/400)
- **Top-up**: `BuyCredits.tsx` routes to checkout with amount; webhook grants based on payment — the `PROJECTS_PER_DOLLAR` rate stays 1:1 ($1 = 1 AI credit)
- **Internal columns** (`quota_projects`, `deduct_project_quota`) remain unchanged — only UI labels change

