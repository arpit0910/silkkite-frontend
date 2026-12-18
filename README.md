# Postpecker Frontend

Standalone React + Vite + Tailwind + Zustand + TanStack Query web application for Postpecker.

## Deploy on a Separate Server
1. Set `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` at build time.
2. Run `corepack pnpm install && corepack pnpm build`.
3. Serve `dist/` with Nginx (`Dockerfile` + `nginx.conf` included) or any static CDN.
4. Ensure the backend server includes this frontend's origin in `CORS_ALLOWED_ORIGINS`.

## Local Development
```bash
cp .env.example .env
corepack pnpm install
corepack pnpm dev
```

## Testing APIs on your computer

For `http://localhost:PORT` or `https://127.0.0.1:PORT`, select **Local Agent** in the request editor’s **Send from** menu. In the backend folder on your computer, run `npm run agent:dev`, then copy its address and pairing token into **Connection details** and select **Pair agent**. Keep the terminal running. The agent calls your API without browser CORS restrictions; pairing lasts until the agent stops or you sign out.

`LOCAL_AGENT_ALLOWED_ORIGINS` must include the exact SilkKite site origin. The default and updated `.env.example` include the production website, `http://localhost:5173`, and `http://127.0.0.1:5173`. If your existing `.env` overrides this list, update it and restart the agent. `LOCAL_AGENT_ALLOWED_TARGETS` defaults to `localhost,127.0.0.1,::1`; add explicit development hostnames as needed.

For HTTPS, the API must speak TLS and its certificate must cover the URL’s hostname or IP. Prefer trusting your development certificate. For a self-signed API you control, Local Agent also respects **Verify TLS** in request settings. Browser Direct always uses browser certificate checks and requires API CORS configuration. A hosted Backend Runner cannot call localhost on your computer.

## Access-control testing

Open a collection's **Run Collection** dialog, then select **Security**. Choose a saved HTTP GET request for a resource owned by one test user, supply valid bearer tokens for the owner and another user, and leave the guest token empty. Set expected access, confirm authorisation, and run the checks. The active environment and saved collection variables resolve the URL.

This first version tests HTTP access decisions: 2xx means access, 401/403 means denial, and other statuses or transport failures are inconclusive. Denial checks require a successful allowed baseline. Review application-level errors and token validity separately. Tokens are held only in panel state and cleared when the panel closes; reports contain no tokens or response bodies. Saved headers, scripts, cookies, inherited auth and client certificates are excluded.

## Marketing website and SEO

The public website targets developers and small teams, with account creation as the primary action. It includes an interactive illustrative preview, a feature guide, dedicated access-control/load-testing/mocking pages, getting-started documentation and an FAQ. Preview interactions use sample data and send no API requests. Login/OTP resistance testing and fuzzing are labelled as planned.

`pnpm build` generates complete HTML for all eleven public routes, plus `sitemap.xml`, `robots.txt`, a noindex `app.html` shell and a real `404.html`. The public entry loads the workspace bundle only when visitors open `/home` or `/docs/:token`. Set `VITE_SITE_URL` before building to change the canonical origin; it defaults to the confirmed production origin, `https://silkkite.arogio.com`. Docker accepts the same build argument.

Deploy the supplied Nginx configuration with the generated files. On another host, map public routes to their generated `index.html`, `/home` and `/docs/*` to `app.html`, and unknown routes to `404.html` with an HTTP 404 status. Do not use a blanket fallback to the marketing homepage. Rebuild after changing public content or the canonical origin.

Each public page has its own title, description, canonical URL, Open Graph/Twitter metadata and truthful JSON-LD. The social image is `public/social-preview.png`, rendered from `public/social-preview-source.svg`. Space Grotesk is self-hosted with its OFL licence in `public/fonts/`. The marketing design record and direction live in `DESIGN.md`, `PRODUCT.md` and `.impeccable/` configuration/surface files; preserve those alongside the implementation.

After deployment, submit `https://silkkite.arogio.com/sitemap.xml` to Google Search Console and inspect representative public URLs. This implementation does not submit to search engines or deploy the site.

The homepage and `/features` share the full feature directory. All currently available platform features are free to use, as confirmed by the product owner; planned login/OTP resistance checks and fuzzing remain clearly labelled as planned. Public pages use readable mobile previews, labelled access-result rows and touch-sized controls. The mobile navigation includes direct sign-in access.

## Platform admin portal

`/admin` loads a separate, noindex portal for authorised platform operators. Deploy the updated `nginx.conf` (or route `/admin` to the generated `app.html` shell on your host) along with the frontend. Provision the administrator with the backend `db:seed:admin` command and `PLATFORM_ADMIN_EMAILS` setting; see the backend README. The portal provides deployment-wide statistics, searchable users, and recorded application crash reports. It shares the regular login session and does not allow user deletion or account impersonation.

Browser crash reporting sends limited code-location diagnostics to this deployment's `/api/v1/crash-reports` endpoint; error messages, request bodies, URL queries and session tokens are excluded. An error boundary provides a reload action for render failures. Browser reports are best effort; backend/API outages can prevent delivery.

Developer workflow additions include request preflight, paired local-agent execution, visible local draft persistence/recovery, revision restoration and downloadable collection CI workflows. The platform admin portal includes password sign-in, grouped incidents, deployment health, verified backups and audit history. See the backend's `OPERATIONS.md` for setup and operational limits; set `VITE_RELEASE_ID` at build time to identify browser crash reports.


## cPanel / Apache deployment

Build with `npm run build`, then upload **all contents of `dist/`**, including the hidden `.htaccess`, into the domain's document root. Replace `index.html`, `app.html`, `admin/`, `home/` and `assets/` together so the HTML and JavaScript come from the same release. Keep hosting-generated Node/Passenger or API proxy directives when updating an existing `.htaccess`.

The build provides physical `admin/index.html` and `home/index.html` entry points. The supplied Apache rules route `/admin`, `/home` and `/docs/*` to the app shell; unknown routes return 404. Open `/admin/` after deployment and refresh it to verify direct navigation. Clear any hosting/CDN cache that still serves the previous build.

The frontend upload does not deploy the backend. Configure the host's `/api/` and `/socket.io/` routes to reach the Node backend, or build with `VITE_API_BASE_URL` set to the backend's public API URL and configure backend CORS. Vite's development proxy is not part of a production build. Seed `admin@silkkite.com` against that backend's production database separately.


Admin sign-in currently uses email and password only; the authenticator enrollment screen is disabled. `/admin` uses `noindex,nofollow,noarchive,nosnippet` metadata and HTTP `X-Robots-Tag` headers in Apache/Nginx, is excluded from the sitemap and remains crawlable so search engines can read its noindex directives. Deploy the rebuilt frontend and hosting rules together. Already indexed URLs may require a search-engine removal request or re-crawl; these rules do not instantly erase existing search results.

## Specs, debugging assistance and reusable templates

The request Body tab provides `form-data` and `x-www-form-urlencoded` grids with editable keys, values and descriptions, per-row and select-all enable controls, a trailing blank row, add/remove actions and Bulk Edit. Multipart rows offer Text/File selection, multiple files under the same key, file clearing and optional content types. Bulk editing changes text fields while retaining file rows; use the grid for multiline values, special keys or significant surrounding whitespace. Uploads retain the existing 5 MB per-file limit and are saved with the request. Switching body modes retains drafts during the editor session.

The workspace uses self-hosted Inter and JetBrains Mono fonts from `public/fonts`, with their bundled OFL licenses. Theme foundations are in `src/ui/tokens.css`; `npm test` includes 42 text contrast checks across light and dark modes. See `DESIGN.md` for workspace styling conventions.

Specs supports file import/download, real YAML/JSON conversion and comparison against an approved baseline or the currently saved specification. Review identifies added/removed endpoints, new required parameters, parameter type changes, request-body and response changes, and server changes. It is review guidance rather than a full compatibility validator: advanced schema semantics and external references still need manual review. Saves include the loaded version to reject stale writes. **Create collection** makes a new copy each time; **Open as request** creates a collection and opens an editable request without sending traffic.

Use **Debug this request** on a failed response, or open **AI** to analyze the active run. The optional diagnostic summary contains measurements, HTTP status, execution mode, error codes/categories and configuration booleans. It excludes URLs, request/response bodies, headers, cookies, error messages and tokens; preview the exact summary before sending. Built-in diagnostic rules work without a model. When a deployment model or supplied model key is available, the prompt and selected summary go to that model. Provider failure is disclosed before returning built-in guidance. Generated assertions append to the current draft and require script approval; they do not replace existing tests or automatically execute. Model keys are cleared when the panel closes.

Catalog includes 14 editable workflow starters covering health, CRUD, authentication, forms, uploads, pagination, webhooks, idempotency, conditional requests, GraphQL and asynchronous jobs. Search by category, keep favorites, configure a name/base URL/resource path and select operations before importing. Templates include no credentials. Published team APIs support search, credential-free structure previews, independent-copy import and unpublishing. Published collection copies retain their saved authentication and variables; review them after import. Catalog publication metadata persists across backend restarts.


## Free team workflows

All platform features are available without subscription gates. Specs includes administrator-configurable design rules, immutable approved baselines, affected-request guidance and a downloadable CI release gate. AI debugging can compare failures with the last successful run’s measurements and draft reviewed status assertions. Catalog supports owner/lifecycle/version/tags and update notices for independent imported copies.

Workspace Settings includes encrypted personal/team runtime secrets with exact allowed origins. Monitor History & alerts includes recent checks, failure confirmation, cooldown, maintenance and recovery notifications, plus registered private workers. Collection reviews include durable comments, independent approvals and explicitly reported CI status. Access checks support resource/ownership variants; bounded schema-derived negative tests are available for saved GET requests. Postman imports provide a downloadable migration report.

Download the portable Local Agent from setup, install it with Node.js 22.18+ and npm, pair, then use the connection check or optional HEAD probe. Run the backend’s `npm run package:agent` before this frontend’s production build to refresh the archive/checksum. The package is unsigned; native installers and signing require separate release infrastructure. See [backend operations](../silkkite-backend/OPERATIONS.md#free-professional-workflows-migration-017) for configuration, trust boundaries and migration/rollback details. External provider usage and hosting can still cost the deployment operator money.

Account and workspace flows now show bounded connection failures, field-specific validation, retry/account-switch controls and queued keyboard-accessible confirmations. Profile token values clear when the panel closes or the account changes. Capture operations display recoverable errors and stop recording on close. SAML sign-in is unavailable pending full assertion validation; email/password and configured OIDC remain supported. See the backend operations hardening notes before deployment, especially SAML session/token revocation and trusted proxy configuration.


Sidebar position and collection/folder/example expansion choices follow the signed-in account across devices. Choices save in the background and reload at sign-in, on window focus and after reconnecting. Browser caches and queued edits are scoped to the account; failed syncs expose **Retry sync**. Another device receives changes on its next sign-in, refresh or window focus. Deploy backend migration 018 and the rebuilt backend before uploading the rebuilt frontend `dist/`; see backend `OPERATIONS.md` for rollout and rollback details.


Copper/sand is shared by the website and app. **Appearance** in the header selects theme, density and side-by-side/stacked request/response layout; these settings follow the account through backend migration 019 and `/me/preferences`. Smaller screens stack automatically. Ctrl/Cmd+Enter sends, Ctrl/Cmd+S saves, Ctrl/Cmd+PageUp/PageDown switch requests and Ctrl/Cmd+K opens the keyboard-accessible command palette. Referenced variables show effective values and scope and support inline save/retry; global variables remain device-local. Deploy/restart the rebuilt backend before uploading the rebuilt frontend.

Public website routes include `/about`, `/contact`, `/privacy` and `/terms`, linked from every footer and pre-rendered for shared hosting. SilkKite identifies Incretive Pvt. Ltd. as its operator. Privacy and Terms are explicitly review drafts, carry `noindex`, and are excluded from the sitemap pending confirmed contact, jurisdiction, retention and approved policy details. No support address or submission form is invented. Website cards use a warm-white surface with a sand border, distinct from the page background.


## Team management release

Both applications track built `dist/` files. Source changes alone do not update an upload-based deployment. Deploy and restart the rebuilt backend with the team POST aliases before uploading this frontend's complete rebuilt `dist/`, including `.htaccess`, HTML entry points and hashed assets. The frontend Apache rules revalidate HTML so new visits use the latest bundles. Purge any host/CDN HTML cache and refresh already-open tabs after rollout. See backend `OPERATIONS.md` for a safe unauthenticated route check that distinguishes an old backend (JSON 404) from the expected authentication response (JSON 401) and a host block (plain 403).

The **Email** workspace tab opens the authenticated SMTP testing sandbox. Create an inbox there, copy the generated SMTP credentials (password shown once), and send to its generated address using a local SMTP client. See `../backend/README.md#email-testing-sandbox-phase-1` for backend setup and a Nodemailer example. Messages are sandboxed and never delivered externally.
