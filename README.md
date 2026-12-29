# Ultimaspark Invoices

Multi-workspace invoicing with branded PDFs, payments, receipts and reports. Hosted on Cloudflare Pages and Supabase.

Use Node 24 and Chrome. Run npm ci and npm test for isolated tests. Run npm run build for public assets. Pages uses the staging branch, build command npm run build and output directory public. Disable branch previews. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY and a random NUMBER_SECRET as encrypted runtime bindings. Never use a service key.

For a fresh project only, review schema.sql before applying it. While email confirmation is still required, verify the owner and insert that UUID in stage.platform. Run personal.sql once before enabling unverified personal signups. Only independently verified IDs and matching addresses belong in stage.trusted_email. The number exercise does not prove email ownership or prevent automated signup. Configure the exact redirect, backups and a verified sender for email recovery. No account credentials or customer data belong in this repository.

## Account controls

Apply accounts.sql after personal.sql, then apply isolation.sql in the same maintenance window before allowing access. Do not stop at an earlier migration. The final policy disables invitations and shared workspace access. Users only see their own workspaces. The single verified platform administrator can review all workspaces. Deploy account-admin.mjs as the Supabase account-admin Edge Function. The handler passes the caller JWT to the database for current-session and superadmin authorization before each admin operation. Keep the privileged key inside Supabase. Configure Cloudflare managed Turnstile for the exact site, set TURNSTILE_SITE_KEY in Pages and configure the matching private secret only in Supabase Auth.

Deleting a user removes sign-in access using Supabase Auth soft deletion. The app retains financial documents, memberships and audit history. Plan ownership continuity before deleting a sole owner. Account verification requires independent proof. Never put passwords in audit events or messages.

Apply security.sql after isolation.sql with one confirmed platform owner. Keep invoice_internal and stage outside the exposed API schemas. Deploy account-admin.mjs to the account-admin Edge Function alongside the Pages release. Signup, password changes and administrator resets use padded Pwned Passwords range checks. Direct Supabase Auth requests are outside this app control. During lookup outages password writes must be retried.
