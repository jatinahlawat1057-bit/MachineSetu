# MachineSetu 5% Commission Setup

## Commission rule
- MachineSetu charges a fixed **5% of the final agreed total rental deal amount**.
- The commission is recorded immediately when an admin confirms the deal.
- The machine owner is responsible for paying the platform commission, as disclosed in the deal-request screen.
- The admin commission dashboard tracks earned, received, and outstanding amounts.
- The admin must only mark a commission as received after money has actually been collected.

## Database migration (required once)
1. Open the MachineSetu Supabase project.
2. Go to **SQL Editor** and create a new query.
3. Copy and run the full contents of `commission-system.sql`.
4. Confirm the `public.machine_deals` table was created.

## Deploy
Push the MachineSetu backend repository to GitHub so Render deploys the new API and admin dashboard. Then build the mobile app (version 1.0.2) so the new deal-request form is included.

## Important payment limitation
This release records the 5% commission as **due** at deal confirmation; it does not automatically debit the owner or collect payment. Automatic collection requires a configured payment gateway/owner checkout flow. Until that is integrated, settle the commission with the owner and then use **Mark commission received** in the admin dashboard.
