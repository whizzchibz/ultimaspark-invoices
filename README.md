# Ultimaspark Invoices

Multi-workspace invoicing with branded PDFs, payments, receipts and reports. Hosted on Cloudflare Pages and Supabase.

Use Node 24 and Chrome. Run npm ci and npm test for isolated tests. Run npm run build for public assets. Pages uses the staging branch, build command npm run build and output directory public. Disable branch previews. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY and a random NUMBER_SECRET as encrypted runtime bindings. Never use a service key.

For a fresh project only, review schema.sql before applying it. While email confirmation is still required, verify the owner and insert that UUID in stage.platform. Run personal.sql once before enabling unverified personal signups. Only independently verified IDs and matching addresses belong in stage.trusted_email. The number exercise does not prove email ownership or prevent automated signup. Configure the exact redirect, backups and a verified sender for email recovery. No account credentials or customer data belong in this repository.
