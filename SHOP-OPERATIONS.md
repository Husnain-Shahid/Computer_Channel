# Computer Channel shop pilot

## Try the counter

Use Node 24 and the locked backend and frontend dependencies. In a clean checkout run `npm ci --prefix backend` and `npm ci --prefix frontend`. Run `node backend/scripts/shopDemo.js` at the repository root. This demo starts its own MongoDB replica set and API on loopback. It generates a fresh demo admin password in the terminal. Open [demo login](http://127.0.0.1:3210/admin/login) and choose Point of Sale. Stopping the demo discards its database. Use only synthetic customer information.

1. Find Shared laptop. Verify seven available. Use All bank to simulate a full bank payment or open the cash drawer first. Complete one sale and inspect the receipt.
2. Look for six in the counter and public catalogue after refreshing. Search for Counter mouse on the public site and Web headset in the counter. Both should be absent.
3. Look at Allocated workstation in Stock & pricing. Four are available at the counter and three online. Change the POS allocation to move inventory between channels. Shared mode instead uses the number as a safety buffer.
4. Try a partial payment with a test phone and name. Check Khata, then collect dues using the same phone. Collections affect balances and cash without increasing sales.
5. Use Register & reports to filter sales, review prices and warranty periods, or export. Excel XML streams all filtered rows. CSV and browser print cover the current page. Use Print / PDF on an invoice for normal or narrow paper. Check printer settings before issuing receipts.
6. Assign staff from existing active non-admin accounts by email. Staff sign in through regular login and open `/shop`. All existing admins have owner privileges. Roles are fixed. F2 selects search, F4 customer, F6 discount and F9 cash where available.

## Rules for the pilot

- Existing products lacking channel data retain web-only behavior. New products in the admin form start POS-only. Product edits preserve current stock. Archive deactivates the product. For receipts use Receive stock. Use Adjust stock for counted corrections with an explanation.
- Product.stock is free quantity. Open orders have already reduced it. Free plus outstanding reservations plus damaged stock gives the tracked physical count. Do not subtract reservations again. Stock reductions at the counter and web checkout use the same Product documents. Checkout and order transitions require a replica set in live environments.
- Allocated receipts enter the web remainder. Set a new POS allocation after receiving stock. A shared buffer can be consumed by POS. Serial tracking is permanent and enabling it requires all free serials and no open reservations. Online checkout automatically selects serials. Check physical labels against journal details before shipping.
- Record PKR in the UI. Journal amounts use paisa. POS recognizes sales on checkout and web orders on delivery. Legacy dashboard figures describe web order value including pending orders. New reports use the shop journal. Full invoice totals are used for matching bills. Category breakdowns show sales lines. Build components appear there while assembled units count once in totals. Discounts are per bill. Assembly fees are separate. Returns are recorded on the refund date.
- A POS invoice can be refunded once per whole line for fully paid invoices. Use the original reference. Damaged units stay unavailable. Credit invoices and online refunds still require a separate reconciliation process. No gateway funds are transferred. Avoid issuing a second sale after a timeout. Retry the unchanged bill in the same tab and check the register before starting over.
- Hold items saves product lines in session storage for the current browser tab. Enter customer, payment, discounts and build details again after resuming. Offline fallback is for reconnecting. Sales require server confirmation. Search results refresh by polling and checkout validates current stock. 
- Quotes do not reserve inventory. Re-enter a quote's products in POS and use its exact reference to record conversion once. Repair and warranty tickets record notes and status history. Use a ticket reference to add updates.
- Cost data remains private. Missing costs prevent profit totals for affected reports. This journal is operational reporting and requires reconciliation before accounting use.

## Release and recovery

1. Test from the feature branch against isolated databases. Run `node backend/scripts/testShop.js`, then `npm test --prefix frontend` and `npm run build --prefix frontend`. Use `npm run build --prefix frontend -- --webpack` when running with linked dependencies.
2. Reconcile local offer changes separately. Use a preview backend with its own replica set and configure the preview frontend to use that backend. Do not point a pilot at a production database.
3. Provide the normal backend environment. Run `node backend/scripts/shopAudit.js` for a read-only stock and order check. Resolve conflicts with the physical count and verify all existing administrator accounts. No product or stock rewrite is required for old records.
4. Prefer managed database backups. For a small store the optional logical export uses a separately stored random 32-byte hex SHOP_BACKUP_KEY. Run `node backend/scripts/shopBackup.js save <absolute-protected-directory>` with an existing protected folder. Keep the key outside the repository and archive. Use a scheduler on a trusted persistent machine, retention controls, and monitored offsite copies. No schedule is installed by this branch. The script limits BSON data to 64 MiB, excludes system collections and does not capture external assets or infrastructure configuration.
5. To rehearse recovery set SHOP_RESTORE_URI to a separate non-production test cluster. Use `node backend/scripts/shopBackup.js restore-test <absolute-archive-path>` with the matching key. It creates a new random database, rebuilds supported indexes and checks counts. Verify representative invoices, product serials, customer and supplier balances and access controls before considering recovery complete.
6. After backup and review, `node backend/scripts/shopAudit.js --import-delivered` imports only historical deliveries with dated status history, leaving cost unknown. Missing delivery dates require investigation. Reruns skip existing entries. This command writes to the configured database.
7. Roll out the API before the frontend in a maintenance window. Test representative transactions, cancellation, refund, user access and end-of-day cash reconciliation with a controlled pilot. Do not retire earlier registers until totals and restore procedures have been verified.

## Remaining scope

The pilot does not implement the full purchasing lifecycle, supplier returns, customer advance allocation, overdue ageing, exchange and credit refund workflows, per-unit partial refunds, autonomous offline checkout, push synchronization, import templates, dedicated trade-in intake, detailed repair parts and technician workflow, custom roles or a complete accounting suite. Production credentials, backup scheduling, live data migration, payment integrations and hardware tests are outside the disposable demo.
