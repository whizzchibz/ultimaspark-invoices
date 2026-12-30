# Ultimaspark Invoices

Multi-workspace invoicing with branded PDFs, payments, receipts and reports. Hosted on Cloudflare Pages and Supabase.

Use Node 24 and Chrome. Run npm ci and npm test for isolated tests. Run npm run build for public assets. Pages uses the staging branch, build command npm run build and output directory public. Disable branch previews. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY and a random NUMBER_SECRET as encrypted runtime bindings. Never use a service key.

For a fresh project only, review schema.sql before applying it. While email confirmation is still required, verify the owner and insert that UUID in stage.platform. Run personal.sql once before enabling unverified personal signups. Only independently verified IDs and matching addresses belong in stage.trusted_email. The number exercise does not prove email ownership or prevent automated signup. Configure the exact redirect, backups and a verified sender for email recovery. No account credentials or customer data belong in this repository.

## Account controls

Apply accounts.sql after personal.sql, then apply isolation.sql in the same maintenance window before allowing access. Do not stop at an earlier migration. The final policy disables invitations and shared workspace access. Users only see their own workspaces. The single verified platform administrator can review all workspaces. Deploy account-admin.mjs as the Supabase account-admin Edge Function. The handler passes the caller JWT to the database for current-session and superadmin authorization before each admin operation. Keep the privileged key inside Supabase. Configure Cloudflare managed Turnstile for the exact site, set TURNSTILE_SITE_KEY in Pages and configure the matching private secret only in Supabase Auth.

Deleting a user removes sign-in access using Supabase Auth soft deletion. The app retains financial documents, memberships and audit history. Plan ownership continuity before deleting a sole owner. Account verification requires independent proof. Never put passwords in audit events or messages.

Apply security.sql after isolation.sql with one confirmed platform owner. Keep invoice_internal and stage outside the exposed API schemas. Deploy account-admin.mjs to the account-admin Edge Function alongside the Pages release. Signup, password changes and administrator resets use padded Pwned Passwords range checks. Version 1.2.3 also requires database approval on password writes. During lookup outages password writes must be retried.

## Password write enforcement
Run node auth-integration.mjs with Docker for an isolated PostgreSQL and GoTrue test. It requires the pinned postgres, curl and gotrue images. No hosted accounts are used. Only Auth and PostgreSQL are real in that suite. The challenge, breach service, admin permission and REST transport are simulated separately.
Apply password-prepare.sql after security.sql, deploy account-admin.mjs, promote the corresponding Pages gateway, then apply password-enable.sql. Check the singleton owner before and after. Keep the function's existing user authorization gate for administrative operations. Signup still requires Turnstile and a valid number. Do not log request bodies or permits.
The service-only RPC issues short-lived approvals. A trigger consumes the permit for the intended user or registration in the same transaction as the password write. Direct password writes including dashboard resets are rejected. Use the app for password changes. Recheck compatibility before changing Auth providers or enabling password hash migrations. For emergency recovery, removing only the invoice_require_permit trigger restores the earlier app-only policy and requires a security review before reopening registration.

Version 1.2.4 uses the named publishable key ultinvoice_pages_v124 in the encrypted Pages binding and the Supabase Edge key dictionary. The secret key ultinvoice_admin_v124 stays in the Supabase Edge dictionary. GET /api/health returns 204 for working gateway access and a 5xx on failure. Check clients before retiring old keys. No JWT signing changes are required.
