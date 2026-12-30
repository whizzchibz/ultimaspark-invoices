# Release history

## v1.0.0-rc.1

Initial private staging baseline. Includes separate workspaces, team roles, business logos, customer and service directories, invoicing, receipt generation, payments, reports and isolated database tests. Email is in test mode.

## 1.0.0-rc.2
Move Supabase configuration into Pages runtime bindings, restrict API routes and scan for publishable keys.

## 1.0.0
Mobile app shell, integrated reports, personal signup number, and verified account controls for invitations and administration.

## 1.1.0
Searchable superadmin directory, manual verification, password resets, suspension, account deletion and read-only review. Cloudflare Turnstile on authentication forms, enforced by Supabase. Restrict inline scripts and check active sessions.

## 1.2.0
Share invoice and receipt PDFs from lists, detail views, customer history and reports. Supported devices pass the PDF and message directly to the system share menu. Other browsers retain addressed email drafts with embedded attachments.

## 1.2.1
Restrict each workspace and its logo storage to its owner, retain audited superadmin review and disable invitations. Apply isolation.sql after accounts.sql. Add two-way authorization and RLS regression tests.

## 1.2.2
Move privileged RPC implementations into invoice_internal and check new passwords against Pwned Passwords.

## 1.2.3
Require single-use password approvals in the Auth transaction for registration, updates and admin resets.

## 1.2.4
Use named Supabase API keys and preserve caller authorization separately. Add a status-only Pages readiness check.

## 1.2.5
Match invoice previews and A4 exports to the new branded layout with alternating item rows, contrasting totals, separate currency instructions and a signature footer. Preserve receipt styling.

## 1.2.6
Add mobile pull-to-refresh in the app and embedded reports. Save pending invoice edits before reloading and preserve the current page.

## 1.2.7
Compact mobile overview, expandable collection chart and shorter sign-in header.
