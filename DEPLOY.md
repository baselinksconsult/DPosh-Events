# Deploy D’Posh Events on Vercel

Keep this guide with the source. The same project serves the home page, shop, admin dashboard and backend. No subdomain is required for the shop. The archive contains no local customer records, payment credentials or dashboard passwords.

## 1. Check the project and account

- For local development use the [local review instructions](README.md). The project can build and run its tests without a Vercel account, credit card, database subscription or gateway keys.
- The Vercel configuration uses one Node.js function and standard static files, headers and rewrites. It relies on the default [Fluid compute duration](https://vercel.com/docs/functions/configuring-functions/duration). Leave Fluid compute enabled for slow payment and email calls. There are no scheduled functions, custom regions, reserved build machines or paid add-ons configured in this project.
- Check [Vercel's terms](https://vercel.com/legal/terms) before publishing. Hobby is limited to personal or non-commercial use. The D'Posh business site needs an account or host that permits its commercial use. Disabling payments does not change the purpose of a company site. Use an existing eligible account where available. Confirm any charge with the account owner before proceeding.
- For a build prompt asking for an upgrade, check the exact error in Deployments, the selected team, the project's root directory, the account's usage limits and the [Git repository restrictions](https://vercel.com/docs/git). Keep the company repository private. Never upload .env or local data. The application variables for Paystack and Stripe control customer checkout only.
- The company must control the DNS for dposhevents.com. Record existing DNS entries before changing anything. Keep existing email and verification records.
- Keep the local preview until the owner signs off. The first Vercel deployment can be public, even if you omit the production flag. A separate test project is the safest way to test with sandbox credentials and no real customer data.

## 2. Create PostgreSQL on Neon

1. Sign in to [Neon](https://console.neon.tech/). Create a project named dposh-production. Choose a region close to your Vercel function region. Keep the default database and role for initial setup, or create a dedicated database and role that owns its schema.
2. From the project dashboard choose **Connect**, select the production branch, database and role, and enable connection pooling. Copy the full PostgreSQL connection string including the TLS parameters. Its hostname should contain -pooler. See [Neon connection instructions](https://neon.com/docs/get-started/connect-neon).
3. Store this value as DATABASE_URL in the Production environment of the corresponding Vercel project. Paste just the URL. Do not include quotes, a variable name or a psql command.
4. For testing create a separate empty project named dposh-test with its own URL. Avoid branching from a production database containing customer data. Never point test deployments at production.
5. The first catalogue request creates dp_records in PostgreSQL, including offers and public portfolio entries. No SQLite upload or manual table creation is needed. Check your database plan’s backup and restore window before launch.

## 3. Link the project without publishing

Install Node.js 26 and npm. Use an extracted copy of the clean ZIP or the release folder. Run these commands from the directory containing package.json and vercel.json in PowerShell.

~~~powershell
node --version
npm.cmd ci
npm.cmd run build
npx.cmd vercel@latest login
npx.cmd vercel@latest link
~~~

In [vercel link](https://vercel.com/docs/cli/link), select the company's team. Create a new project called dposh-events, or link the correct existing project. Choose ./ as the project root. Keep the .vercel folder private. For sandbox tests use a second extracted folder linked to a different project, for example dposh-test. Check the project name before every deployment.

In the Vercel dashboard, open the project. Use **Other** as the framework preset, **Node.js 26.x**, the **npm run build** command and **site** as the output directory. The configuration lives in vercel.json. Keep the root at the directory containing api/, lib/, site/ and src/. Uploading only site/ leaves out the backend. The local npm start command is for your computer only.

## 4. Configure the first deployment

Open **Project → Settings → Environment Variables**. Add each variable separately, select Production for this project, and save. Mark secrets sensitive where available. See [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables).

| Name | Value |
| --- | --- |
| DATABASE_URL | This project’s pooled Neon connection string |
| ADMIN_PASSWORD | A unique password generated in a password manager, 16 to 128 characters without surrounding spaces |
| SITE_URL | Exact HTTPS origin, with no path or trailing slash. Use https://dposhevents.com for launch. For testing use the exact assigned project URL, such as https://your-test-project.vercel.app |
| ENABLE_PAYMENTS | false |

The four values above suffice for the website, admin, requests and database. The .env.example file lists all supported settings. Keep actual secrets out of source code, the browser, screenshots, Git and chat. If the test project URL isn't known yet, deploy with payments off, copy the actual stable project domain from Vercel, update SITE_URL and redeploy before testing forms.

For normal Vercel Preview deployments, configure a different test DATABASE_URL and ADMIN_PASSWORD in the Preview scope. Use the unique deployment URL. The application disables outgoing email and new payments in Preview. For payment testing use the **Production scope of the separate test project** with sandbox credentials. Keep that test project restricted to testers and ensure provider webhooks can reach it. Remove it after testing.

## 5. Deploy the test build and verify storage

From the test project folder run the following only when ready to put the test build on Vercel.

~~~powershell
npx.cmd vercel@latest deploy --prod
~~~

Open the resulting project domain. After changing any project variable, run the deployment command again or select **Deployments → Redeploy**. Existing deployments retain the older settings. See [Vercel deploy](https://vercel.com/docs/cli/deploy).

1. Visit /api/catalogue. Expect JSON with 13 products, 12 initial gallery entries, an fx quote if available and the enabled payment channels.
2. Visit /admin/ on the same origin as SITE_URL. Enter the password for that project. Create a private client event and reload. It must still be there.
3. To check the database without viewing customer details, run the following in the correct Neon project’s SQL Editor.

~~~sql
SELECT kind, count(*) FROM dp_records GROUP BY kind ORDER BY kind;
~~~

4. Submit an enquiry with a company-controlled address. Confirm it appears in Enquiries. With email off, the messages remain queued. A 503 usually means database or login configuration is incomplete. A 403 on sign-in or forms can mean a domain mismatch. Production accepts the exact SITE_URL and Vercel’s VERCEL_PROJECT_PRODUCTION_URL. Preview accepts its generated deployment and branch addresses. Keep Vercel system environment variables enabled and redeploy after changes.

## 6. Set up transactional email

1. In [Resend Domains](https://resend.com/domains), add a sending domain such as mail.dposhevents.com. Add the exact DNS records shown by Resend at the domain's DNS provider. Keep the company's existing mailbox records. Wait for verification.
2. In [Resend API keys](https://resend.com/api-keys) create a sending key restricted to the verified domain. Add the following variables to Vercel and redeploy.

| Name | Value |
| --- | --- |
| RESEND_API_KEY | Private sending key |
| MAIL_FROM | A sender on that verified domain, for example orders@mail.dposhevents.com |
| STUDIO_EMAIL | The monitored business inbox for alerts and replies. Use a controlled test inbox for staging. |

3. Submit a fresh enquiry and confirm both emails arrive. Use Outbox to resend earlier queued or failed items individually if needed. Sent means accepted by Resend. Check the provider for delivery and bounces.

## 7. Configure customer payments

### Paystack for NGN

1. Use the company's [Paystack dashboard](https://dashboard.paystack.com/). Select Test mode, open **Developers → API configuration** and copy the test secret key into PAYSTACK_SECRET_KEY.
2. In that same mode, register the HTTPS webhook URL ending in /api/paystack on your test project address. The final production URL will be https://dposhevents.com/api/paystack. The server provides the customer return address automatically.
3. Generate the mode-specific webhook signing secret and save the full value as PAYSTACK_WEBHOOK_SECRET. For an older integration using only x-paystack-signature leave this variable empty until the new signature is active. Verify delivery of charge.success. See [Paystack signing and retries](https://paystack.com/docs/payments/webhooks/).
4. Confirm business activation, payout account and live-mode approval before switching to live keys.

### Stripe for USD

1. Confirm the company can use a [Stripe account in its registered country](https://stripe.com/global). Nigeria appears through Paystack’s extended network. A Paystack account alone does not supply Stripe API keys. If the company lacks a supported direct Stripe account, leave both Stripe variables empty. USD prices and requests remain available. This build cannot collect USD automatically without Stripe.
2. Create a [Stripe sandbox](https://docs.stripe.com/keys). Set STRIPE_SECRET_KEY to its secret key.
3. In **Workbench → Webhooks → Create an event destination**, choose account events, snapshot payloads and a webhook endpoint. Select checkout.session.completed and checkout.session.async_payment_succeeded. Use the test origin followed by /api/stripe. For production use https://dposhevents.com/api/stripe. Store that endpoint’s signing secret in STRIPE_WEBHOOK_SECRET. See [Stripe webhooks](https://docs.stripe.com/webhooks).
4. Never mix a Stripe and Paystack signing secret. Both may have similar prefixes.

### Test before taking money

Set ENABLE_PAYMENTS to true in the test project after the email variables and at least one gateway are configured. Redeploy. Use only provider test payment methods and controlled inboxes. The email service sends real messages in this test project.

1. Go to /shop. Select Ask Banke, submit a booking request and review it under Admin → Orders. Approve the current total and create a payment link. Confirm delivery to the test mailbox.
2. Complete the hosted test checkout. Check the provider webhook response, Admin → Payments, the order status and the customer receipt. Replay the test notification via the provider dashboard to confirm only one payment is recorded. Check a cancelled transaction remains unpaid.
3. Under Products, supply a working HTTPS delivery address for each digital product, including the sample. Test a digital-only purchase and its 24-hour link. The final file address must have its own protection if access needs to remain restricted.
4. Verify USD against the dated Frankfurter quote on the shop page. Each eligible product is priced in naira divided by NGN per USD and rounded once to cents. The server checks for a fresh rate on demand about hourly, caches recent quotes for outages, and suspends new USD pricing when no quote under five days old is available. Changes require the customer to review stale basket prices. Payment links already issued keep their totals. These are [reference rates](https://frankfurter.dev/), so a card issuer may apply separate conversion rates or fees.

## 8. Launch on the custom domain

1. Return to the production project and its own folder. Use the production Neon database, separate admin password, verified sender, real studio inbox and SITE_URL=https://dposhevents.com. Leave ENABLE_PAYMENTS=false initially. Deploy from that folder using the command in step 5.
2. In **Settings → Domains** add dposhevents.com and www.dposhevents.com, redirecting www to the apex. At the DNS host use the exact records Vercel displays for each name. Do not type /shop into DNS. Wait for valid configuration and HTTPS. See [Vercel domain setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain).
3. Verify /, /shop, /admin/ and /api/catalogue on the final domain. Verify your contact details, photo permissions, file links, inventory and policies. Repeat the email test. Production begins with approved NGN prices. Your changes to the test database do not carry over.
4. Set the live API keys, live webhook URLs and respective live signing secrets in each provider account and Vercel. Only configure gateways the business can use. Set ENABLE_PAYMENTS=true and redeploy. Review the enabled flags on /api/catalogue. These flags confirm configuration presence only. Monitor the first authorized live transaction through to the receipt and provider dashboard.
5. For a payment issue set ENABLE_PAYMENTS=false and redeploy. Retain the provider secrets and webhook endpoints to process outstanding checkouts. Reconcile open links at the provider. Use the previous stable deployment for a code rollback. Restoring data is a separate operation.

See README.md for the planner workflow, local startup and fulfilment limitations. Membership renewals, refunds and shipping arrangements are handled manually.
