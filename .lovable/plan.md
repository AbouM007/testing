

# Automated Email System

## Overview
Build 4 transactional email triggers using the existing verified `notify.creax.io` domain and Lovable's built-in email infrastructure. Also add an admin Email Templates page for editing templates via HTML/text.

No changes to `generate-video-ad` or any file with existing build errors.

## What Gets Built

### 1. Email Infrastructure Setup
- Set up email queue tables, RPC wrappers, cron job (via built-in tooling)
- Scaffold the transactional email Edge Functions (`send-transactional-email`, unsubscribe handler, suppression handler)

### 2. Four Email Templates
All templates match your brand (purple #7c3aed, Creax logo, Inter font, clean white card design matching your existing auth emails):

| Template | Trigger Point | Content |
|---|---|---|
| **Plan Purchase** | Payment webhooks (Stripe, Whop, Paddle, Dodo, FastSpring) after plan activation | "Welcome to [Plan]! You have [X] AI credits." + Dashboard button |
| **Project Ready** | `generate-landing-images`, `fal-webhook`, `heygen-webhook`, `merge-video-scenes` when status becomes `ready`/`done` | "Your project is ready!" + View Project button |
| **Low Balance** | `activate-free-lp` after deduction, when remaining credits ≤ 10 | "You have [X] AI credits left" + Top Up button |
| **Admin Credit Grant** | `admin-manage-user` after quota adjustment | "Your balance has been updated (+X AI credits)" + Dashboard button |

### 3. Trigger Integration (Edge Functions to modify)
Add `send-transactional-email` invoke calls to these existing functions — **only appending code, not modifying existing logic**:

- `activate-free-lp` — add low-balance check after deduction (lines after the deduct call)
- `admin-manage-user` — add email send after quota adjustment success
- `generate-landing-images` — add email send after status set to `ready`
- `fal-webhook` — add email send in `finalizeProject` when status is `ready`
- `heygen-webhook` — add email send after status set to `done`
- `merge-video-scenes` — add email send after status set to `done`
- 5 payment webhooks — add email send after plan activation

### 4. Admin Email Templates Page
New page at `/admin/emails` with:
- List of all 4 email templates with preview
- Click to edit: opens an editor where admin can modify the HTML/text content directly
- Templates stored in a new `email_templates` database table (template_name, subject, html_content, updated_at)
- The `send-transactional-email` function checks this table first — if a custom version exists, it uses that instead of the default React Email template
- Admin sidebar gets a new "Emails" link with Mail icon

### 5. Unsubscribe Page
New page at `/unsubscribe` matching app design, allowing users to opt out of non-essential emails.

## Files Created
- `supabase/functions/_shared/transactional-email-templates/plan-purchase.tsx`
- `supabase/functions/_shared/transactional-email-templates/project-ready.tsx`
- `supabase/functions/_shared/transactional-email-templates/low-balance.tsx`
- `supabase/functions/_shared/transactional-email-templates/admin-credit-grant.tsx`
- `supabase/functions/_shared/transactional-email-templates/registry.ts`
- `src/pages/admin/AdminEmails.tsx`
- `src/pages/Unsubscribe.tsx`

## Files Modified (append-only, no breaking changes)
- `src/components/AdminSidebar.tsx` — add Emails link
- `src/App.tsx` — add routes for `/admin/emails` and `/unsubscribe`
- `supabase/functions/activate-free-lp/index.ts` — add low-balance email trigger
- `supabase/functions/admin-manage-user/index.ts` — add credit grant email trigger
- `supabase/functions/generate-landing-images/index.ts` — add project-ready email trigger
- `supabase/functions/fal-webhook/index.ts` — add project-ready email trigger
- `supabase/functions/heygen-webhook/index.ts` — add project-ready email trigger
- `supabase/functions/merge-video-scenes/index.ts` — add project-ready email trigger
- 5 payment webhook files — add plan-purchase email trigger

## Database Changes
- New `email_templates` table for admin-editable templates (template_name, subject, html_content, text_content, updated_at, updated_by)

## What Will NOT Be Touched
- `generate-video-ad/index.ts` (has existing build errors — left as-is)
- No existing logic modified — only new code appended at trigger points

## Deployment
All modified edge functions will be deployed after changes. `generate-video-ad` will be excluded from deployment.

