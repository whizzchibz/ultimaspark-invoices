# Ultimaspark Invoices

Multi-workspace invoicing with branded PDFs, payments, receipts and reports. Release candidate for Cloudflare Pages and Supabase.

Use Node 24 and Chrome. Run npm ci and npm test for isolated tests. Run npm run build for public assets. Pages uses the staging branch, build command npm run build and output directory public. Disable branch previews. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY as encrypted runtime bindings. Never use a service key.

For a fresh project only, review schema.sql before applying it. A database administrator must add the verified owner UUID to stage.platform. Configure the exact authentication redirect, verified SMTP and backups before production. No account credentials or customer data belong in this repository.
