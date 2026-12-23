# D’Posh Events · Vercel release

The public site and shop share one project and one API. The main address is https://dposhevents.com and the shop is https://dposhevents.com/shop. The dashboard is at /admin/. Nothing in this archive publishes a site, connects an account or transfers local test records.

For instructions from an empty Vercel account, follow [DEPLOY.md](./DEPLOY.md).

## Local review

Use Node.js 26 and npm. On this developer PC, open Start release.cmd in DPosh-Release. The local copy recognises the existing Phase 2 password. If you extracted the clean archive onto a different machine, run npm ci and npm run build, then start with a private local password. PowerShell can prompt without writing the password to command history.

~~~powershell
$env:LOCAL_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'Local admin password')).Password
npm start
~~~

Visit http://127.0.0.1:4175/ and http://127.0.0.1:4175/admin/. Local storage uses data/studio.sqlite. Keep the same password on subsequent starts. Local mode never sends email or creates a real payment. Run npm run backup for a verified local SQLite backup. Run npm test with Chrome installed for isolated browser and PostgreSQL-compatible tests. The tests use PGlite and mocked services, keeping your local records untouched.

## Planner’s workflow

1. In Enquiries, open a request and choose **Create client event**, or go straight to **Client events → Add client event**. Save the brief, contact details, venue, guest count, budget, date, time, notes and planning stage here. This record is private to dashboard users.
2. When ready to share, open the saved record and choose **Create gallery draft**. Only the date and venue carry over. Confirm they are suitable for publication. Alternatively use **Event gallery → Add event**. Add a title, category, city, story and up to five approved photos. The first photo is the cover. Save with **Publish in Our work** off to keep a draft. Enable it when approved. Uncheck and save to unpublish. The original design assets under site/img are static public files, so never place private photos there.
3. In **Orders**, review prices, capacity, stock and delivery terms with the customer before approving a request. For services, reserve an appointment and confirm it in **Bookings**. Appointment slots use Lagos time. A preferred date alone does not book a slot.
4. **Outbox** shows customer confirmations, appointment updates, payment links, receipts and studio alerts. New messages are submitted automatically when Resend is configured. Queued or failed messages need **Send email** after correcting configuration. Sent means Resend accepted it. Check the provider for actual delivery or bounces. Follow up by phone when the customer supplied only a phone number.

## Configure Vercel

Extract the archive. Import the project root containing package.json, api and vercel.json into Vercel via a private Git repository or use the Vercel CLI from that directory. Keep the framework set to Other, Node.js 26.x, build command **npm run build**, output **site**. The [Node.js function](https://vercel.com/docs/functions/runtimes/node-js) in api/studio.mjs handles /api routes. The site directory alone would omit the backend.

Use separate Preview and Production database credentials and passwords. Never commit secrets. Enter them in Vercel project environment settings. Redeploy after changes. Use the deployment-specific URL for a preview. Production supports the configured SITE_URL and Vercel’s assigned production domain. Use the same address throughout sign-in. Connect dposhevents.com and redirect www to that address. Do not use the production database in previews.

| Variable | What to set |
| --- | --- |
| SITE_URL | https://dposhevents.com in production. Preview uses the generated VERCEL_URL. |
| DATABASE_URL | Pooled PostgreSQL URL with TLS. Connect [Neon via the Vercel Marketplace](https://vercel.com/docs/postgres) or use a compatible PostgreSQL database. |
| ADMIN_PASSWORD | Unique random password of 16–128 characters without leading or trailing whitespace. Keep in a password manager. This version has one shared studio login. |
| RESEND_API_KEY | Server-side Resend sending key. |
| MAIL_FROM | Address on a verified sender domain, for example D’Posh Events <hello@dposhevents.com>. |
| STUDIO_EMAIL | Monitored inbox for studio alerts and replies. |
| ENABLE_PAYMENTS | Start with false. Use true after provider and email setup. |
| PAYSTACK_SECRET_KEY | Paystack NGN secret key, scoped to the chosen environment. |
| PAYSTACK_WEBHOOK_SECRET | Set only for Paystack’s dedicated webhook signing secret. Leave blank for legacy x-paystack-signature using the secret key. |
| STRIPE_SECRET_KEY | Stripe server key for USD Checkout, if the business has an eligible account. |
| STRIPE_WEBHOOK_SECRET | Signing secret for this Stripe endpoint in the matching mode. |

The database role needs permission to create and update dp_records. The first catalogue request creates the table and seeds 12 portfolio entries and 13 offers. Uploaded gallery images are compressed and stored in PostgreSQL. Enable backups at the database provider and test recovery. A new database starts with no test clients, orders or passwords. Set DATABASE_URL and ADMIN_PASSWORD before testing. Without them the hosted API returns 503.

### Email and payments

Configure [Resend](https://resend.com/docs/api-reference/emails/send-email) and verify the sending domain. Confirm a controlled enquiry reaches both the studio inbox and customer mailbox. On Vercel previews, outbound messages and payment creation are disabled. For end-to-end tests use a separate, access-controlled staging project with its own database, canonical SITE_URL, provider test credentials, test webhooks and a controlled recipient. The staging project must run in Vercel’s Production environment for these tests. Allow the payment provider to reach its signed webhook endpoint.

* [Paystack](https://paystack.com/docs/payments/webhooks/) receives NGN payments. Register https://dposhevents.com/api/paystack for charge.success. The server checks the signature and [verifies the transaction](https://paystack.com/docs/api/transaction/) before marking an order paid.
* [Stripe](https://docs.stripe.com/webhooks) handles USD. Register https://dposhevents.com/api/stripe for checkout.session.completed and checkout.session.async_payment_succeeded. Only paid sessions with matching currency, amount and order reference qualify.
* Substitute the staging origin when testing. Test successful, failed, cancelled and repeated notifications. Confirm that only one payment and receipt appear. A return to the shop alone never marks an order paid. Keep each provider’s credentials in place while payments are outstanding, even if you pause new payment links.
* New paid checkout requires ENABLE_PAYMENTS=true, all three email variables and the provider settings for that currency. If configuration is absent, customers can submit requests. Incorrect credentials can still cause provider errors. Check the provider logs and Outbox before launch.

### Before opening to customers

- Verify contact details, social links, public imagery rights, planning copy, privacy text, cancellation and fulfilment terms with the owner. Check the 12 original portfolio entries and unpublish any that lack permission.
- In the dashboard review each offer, currency, stock and availability. The supplied naira prices are approved. Eligible USD prices are derived from NGN on the server using the [Frankfurter reference rate](https://frankfurter.dev/), rounded per unit to US cents. The server checks for updates on demand about once an hour. If the feed fails it can use a saved quote for up to five days from its date, then disables new USD orders. NGN remains available. Approved payment links retain their order amounts. Review current prices when approving older requests. The Centrepiece Kit and Lagos kitchen class stay in naira. Set a working HTTPS delivery URL for every download, including the free sample. Test these with a non-admin browser. The 24-hour site link redirects to that destination. Use protected file hosting if the final URL itself needs access controls.
- Only approved, configured digital-only baskets can check out immediately. Other requests require review under Orders, price approval and creation of a payment link. Stock is reserved when the link is created. Reconcile expired or abandoned links with the provider before manually adjusting inventory. Shipping and tax are not calculated separately. Confirm that listed totals cover the agreed charges. Membership payments cover 30 days. Renewals, refunds and disputes require manual handling.
- Test sign-in, sign-out, an enquiry, a gallery draft and publication, a shop request, booking conflict handling, a receipt and a file download. Verify on mobile and desktop. Keep test and live credentials separate. Dashboard lists show the 500 most recently changed records per section.
- Roll back the deployment if the release fails. Pause new payment links with ENABLE_PAYMENTS=false and redeploy. Reconcile any in-flight transactions before making database changes. A code rollback does not roll back the database.

