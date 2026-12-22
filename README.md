# Embernix | Phase 05

Full cumulative source package, including Phase 01 foundation, Phase 02 commerce management, Phase 03 payment infrastructure Phase 04 UI refinement, and Phase 05 support tickets. This remains a development build until actual Supabase configuration, payment approval, end-to-end testing and deployment.

## Quick start
Node.js 20.9+ (Node 22 LTS recommended).
```bash
npm ci
npm run dev
```
Open http://localhost:3000. Without credentials, local development shows a sample catalog, not actual products or prices. Account and admin operations require Supabase. No fake payments or sample admin credentials are included.

## Upgrade from Phase 04

1. Back up your project and Supabase database. Extract this cumulative package into a new folder or merge it with your current project.
2. Preserve your existing `.env.local` and any locally customized logo/assets. No new environment variables are required.
3. Open the Supabase SQL Editor and run `supabase/migrations/004_support_tickets.sql` **once**. If 001–003 are already installed, do not run them again. Fresh installs require 001, 002, 003 and 004 in order.
4. Run `npm ci` and `npm run dev`.
5. Test customer and administrator tickets with separate verified accounts before deployment.

## Phase 05 additions

- WB02 welcome banner: blue gradient with the original Embernix mark as a cropped watermark, keeping the overview statistics below it.
- ST02 customer ticket table (number, subject, status); administrator table also shows customer and last update. Both have server-side search, status filter and pagination.
- Create a ticket, choose a category, exchange private plain-text replies, close and reopen. Customers see only their own tickets; admins can manage all tickets.
- Statuses: Open (awaiting staff), Replied (awaiting customer), Closed. A customer reply returns a ticket to Open; a staff reply marks it Replied.
- Support entry at `/support`, customer area at `/account/tickets`, admin queue at `/admin/tickets`.
- In-app ticket notifications with direct conversation links. Admin notifications are accessible in the existing storefront notification menu. The queue and threads refresh after mutations; no live chat, email dispatch, attachments, internal notes or assignment system.
- Verified email and database-enforced authorization; new tickets limited to 10 per hour per customer and replies to 20 per minute per actor per ticket.
- Existing products, orders, payments, login and storage are unchanged.

## Upgrade from Phase 03

1. Stop the development server and back up the existing project. Extract this cumulative source into a separate folder, or merge into your current project.
2. Preserve your existing `.env.local`, custom branding/assets, and Supabase content. Do not replace your real credentials with the example file.
3. If migrations 001, 002 and 003 are already installed, run only `004_support_tickets.sql`.
4. Run `npm ci` and `npm run dev`.
5. Check the storefront and sign in using your existing account. Verify the profile, purchases, admin editor and notifications on your connected Supabase project before deployment.

Phase 04 keeps the current checkout provider selection, webhook endpoints, private downloads, SQL policies and email configuration unchanged. Payment activation remains your separate deployment task.

## Phase 04 UI refinement

- Borderless Neutral Graphite design and consistent Inter scale, with solid Electric Blue accents. Original mark.svg unchanged.
- Single-row header, database-driven category mega menu, account avatar menu, admin-only admin link and notifications dropdown.
- Compact full-width footer; search-first hero; aligned inset product cards; empty home sections hidden.
- Category banner, All products navigation, price range, free/paid and featured filter, search and sortable catalog. Product detail remains 70/30 on desktop; product artwork is managed through the rich-text overview rather than displayed automatically.
- Two-column shopping cart, compact customer overview, brand gradient profile, contained navigation, recent purchases, download search/sort, orders and notification rows.
- Five split-screen authentication routes with the same original geometric brand panel, no decorative form icons or social-auth providers.
- Admin grouped collapsible sidebar, striped management tables, editor tabs and a native confirmation dialog. Releases and add-ons still have their dedicated management pages.
- Responsive layout rules, skeleton states, accessible focus rings and reduced-motion handling.

## Upgrade from Phase 02
1. Back up your project and existing database. Extract this cumulative package into a new folder or merge it with your existing source. Preserve your own .env.local and any asset/content edits.
2. If you already ran 001 and 002, run 003_payments.sql then 004_support_tickets.sql in the Supabase SQL Editor. If only 001 is installed, run 002, 003 and 004. Do not rerun earlier migrations or delete existing data.
3. If starting with a fresh Supabase project, run 001, 002, 003 and 004.
4. Run `npm ci` and restart the development server.

## Supabase setup
1. Copy `.env.example` to `.env.local`. Set the project URL and publishable (or legacy anon) key; never put service-role credentials in NEXT_PUBLIC variables. Turn preview mode off.
2. Enable email/password registration and email confirmation. Set Site URL and allowed callback URLs for localhost/production.
3. Configure custom SMTP before production (see AUTH-EMAILS.md).
4. Register and verify your account. Promote only your own account from SQL Editor:
```sql
update public.profiles set role='admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```
5. Sign in, open /admin and create products/categories. The database starts with the category structure but no actual commercial product records.
6. Upload covers, create rich-text overviews, publish releases and configure legal pages. Release ZIPs are private. Use actual legal content and prices before launch.

## Phase 02 additions
- Tiptap product overview editor: headings, formatting, lists, quotes, code, links, image URL and image uploads. Stored as validated JSON and rendered using safe React blocks; old plain-text descriptions still render. Cover remains separate from overview.
- Product SEO: title, description, index toggle and optional social preview; fallback to product cover.
- Admin coupon create/edit/deactivate. Coupons are global percentage discounts, not per-product. Cart previews use server prices and an active coupon, and require sign-in. Estimated totals exclude tax. Paid checkout independently revalidates prices and coupons in Phase 03.
- Verified-email free product claims: atomic database order, order items and ownership. Duplicate claims create no duplicate order or purchase. A paid product cannot be claimed with a 100% coupon. Free products are claimed separately from paid carts.
- Customers can open individual order details, see all available releases for owned products and download private ZIPs using expiring signed links.
- Admin release notes editing, add-on relationship removal, safe unpublish/deactivate, category deletion restricted by existing references, review replies/moderation and searchable/paginated loaded records.
- Review edits for verified buyers, public team responses and edited indicators.
- Notification filtering and pagination, targeted admin announcements through a product/customer selector.
- Existing Neutral Graphite design, Inter font, layouts, logo watermark and brand colors preserved.

## Phase 03 additions
- Environment-selected Paddle or Whop checkout; no provider choice for buyers.
- Verified server-side order snapshots, one-time USD price validation, tax-exclusive pricing, coupon validation, signed webhook verification, and idempotent download grants.
- Paddle multi-product checkout and single-product Whop hosted checkout; Whop coupons require a matching provider promo code.
- Paid order status, purchase notifications, tax/discount breakdown, refund/dispute handling and admin review flags.
- See PAYMENT-SETUP.md for setup, supported event types and limitations.

## Important limitations
- Paid checkout is implemented but disabled by default. Provider approval, sandbox verification, and live configuration are required. See PAYMENT-SETUP.md.
- Server-side quote does not process taxes or payment. No fake transactions or grants.
- Admin tables fetch up to 500 records; notification page fetches up to 200. Pagination is local within those results. Larger-scale server pagination is future work.
- Rich overview uses a supported subset of Tiptap blocks; arbitrary HTML/embed scripts are not supported.
- Storage and email workflows require a configured real Supabase project. The local database test mocks Supabase auth/storage tables and roles; it is not a substitute for live checks.
- Product previews and prices in development are placeholders. Legal pages are unpublished until filled. Browser visual verification remains pending in this environment.

## Verification
```bash
npm run typecheck
npm run test:db
npm run test:payments
npm run build
```
The included PGlite test runs all four migrations in a fresh in-memory database with minimal Supabase-like auth/storage schemas, then tests public catalog access, anonymous/unverified rejection, atomic zero-price claims, duplicate claims, paid and unpublished rejection, coupon math, ownership and order RLS, review ownership, release access and notification delivery, private ticket reads, reply and status transitions, anti-spam and staff permissions. It creates no real accounts or cloud data.

## Next phase
- Complete sandbox end-to-end payment tests with real credentials, including refunds and disputes, and launch readiness checks.
- Complete live Supabase RLS, storage, Auth email, Realtime and browser QA; finalize assets and legal content before production deployment.

No credentials, node_modules or generated build output included.
