# Computer Channel free demo

For a personal, non-commercial demonstration, use Vercel Hobby, Render Free, MongoDB Atlas Free and Cloudinary Free. Keep within free limits. Leave paid upgrades and Google Maps disabled. Use synthetic data only.

## First deployment

1. In Vercel, import this repository with the Next.js preset and root directory `frontend`. Choose Node 24. Set `NEXT_PUBLIC_API_BASE_URL=/api`. Reserve the production domain or create an initial deployment to get its URL. API requests will fail until step 4.
2. In Atlas create a free cluster, preferably in Singapore. Use a dedicated database user with read/write access only to the demo database. Copy the Atlas driver URI with the database name in its path. Create a free Cloudinary account for demo images.
3. In Render create a Blueprint from [render.yaml](render.yaml). Verify the free web service plan before applying. Set CLIENT_URL to the exact HTTPS Vercel production origin without a trailing slash. Enter MONGODB_URI, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. Supply two different random JWT secrets of at least 64 characters. To generate each locally run `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Keep both secrets on Render. Add the service's outbound IP ranges to the Atlas network access list. Redeploy if the first connection failed. Check that the Render root URL returns JSON with status ok.
4. In Vercel set BACKEND_ORIGIN to the Render HTTPS origin with no trailing slash or /api suffix. Keep NEXT_PUBLIC_API_BASE_URL set to /api. Choose Singapore for functions if available. Redeploy so the rewrite picks up the new origin. Never put database credentials or signing secrets in Vercel public variables.
5. For a new demo database, temporarily allow your local IP in Atlas. Install backend dependencies with `npm --prefix backend ci`. Use an ignored backend/.env based on backend/.env.example with the demo database and required settings, including ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD. Verify the target database before running `npm --prefix backend run seed:admin` once. Remove the temporary IP rule and seed credentials. Add sample products in the admin panel. A deployment does not copy local records.
6. Visit /api/categories through the Vercel domain. Test a new session, account switching, cart, checkout with dummy data and admin stock changes. Check for 429 responses across different visitors behind the proxy. Test the first visit after 15 minutes idle, including retry. Verify mobile scrolling and reduced motion on a real device.

## Runtime behavior

Home and catalogue use request-time rendering with a shared cache restricted to five public queries. Products and offers refresh every 30 seconds, updates every 5 minutes and categories hourly. Revalidation occurs on demand so stale results may appear briefly. Product details and private requests bypass this cache. Render Free may take about a minute to wake. The home page keeps its quick server timeout and retries in the browser. No keep-alive service is required.

## Checks

Run `npm --prefix frontend ci`, `npm --prefix frontend run test`, `npm --prefix backend run test:ci` and `npm --prefix frontend run build`. The build needs access to Google Fonts. Run `npm --prefix frontend run lint` separately to review outstanding React hook diagnostics.

## Operating the live site

- The public domain is https://computer-channel.vercel.app. Check the deployed Git revision at /release. Render uses the public repository connection. After changing backend code, check the active revision and deploy the latest commit manually if needed.
- Catalogue filtering runs on the Next.js server with a 12-item response. It currently scans the cached public API batches for hardware facets and effective prices. As inventory grows, profile cache misses and move aggregate filters into the API if needed.
- Successful storefront admin writes request an immediate tag refresh via /store-cache. Direct API edits and disconnected clients rely on the timed expiry. The browser does not automatically update pages already open in another tab.
- In Vercel project Logs, filter for store.vitals (LCP, INP, CLS, FCP and TTFB), store.client, store.server or store.upstream. The browser sends numeric metrics and broad page groups only. Logs have plan-dependent retention. No third-party monitoring credentials are needed.
- In GitHub Actions open Storefront health. Checks run on frontend pushes, manual dispatch and every two hours. On failure, inspect the failed step and rerun after fixing it. An empty inventory emits a warning. Run the same checks locally with node scripts/check-live.mjs.
- Google Search Console uses the URL prefix https://computer-channel.vercel.app/. Set GOOGLE_SITE_VERIFICATION to the HTML tag content in the production Vercel environment and redeploy before verifying ownership. Submit sitemap.xml after verification.
