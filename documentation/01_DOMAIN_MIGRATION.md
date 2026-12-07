# 01 — Named Domain Migration & GitHub Pages SSL Setup

Follow these steps once you have purchased or chosen a tailored domain (for example, `assess.yourdomain.com` or `yourdomain.com`).

## Step 1: Configure DNS Records at Your Registrar (Cloudflare, Namecheap, Route53, etc.)

### Option A — Subdomain (Recommended: `assess.yourdomain.com`)
Add a single **CNAME** record:
- **Type:** `CNAME`
- **Name / Host:** `assess` (or your chosen subdomain)
- **Target / Value:** `ngrace14-dev.github.io`
- **TTL:** `Auto` or `300` seconds (keep low during initial rollout)
- *(If using Cloudflare, start with DNS-only / grey cloud until GitHub issues the TLS certificate, then you can enable proxy if desired.)*

### Option B — Apex / Root Domain (`yourdomain.com`)
Add GitHub Pages **A** records:
- `185.199.108.153`
- `185.199.109.153`
- `185.199.110.153`
- `185.199.111.153`
Plus an optional `www` `CNAME` pointing to `ngrace14-dev.github.io`.

## Step 2: Bind the Custom Domain in GitHub Pages
1. Open the repository on GitHub → **Settings → Pages**.
2. Keep **Source** set to **Deploy from a branch** → **`main`** / **`/ (root)`**.
3. Under **Custom domain**, enter `assess.yourdomain.com` (or `yourdomain.com`) and click **Save**.
   - GitHub will automatically commit a `CNAME` file to the root of `main` (pull locally with `git pull origin main` afterwards, or commit a `CNAME` file directly containing your domain name).
4. Wait 2–10 minutes for DNS check + Let's Encrypt certificate provisioning, then check **Enforce HTTPS**.
   - *Important:* HTTPS is required so `window.crypto.subtle` (for `SHA-256` email hashing), `navigator.clipboard`, and `fetch()` webhook calls work reliably across all browsers.

## Step 3: Post-Migration Hardening & Branding Checklist
Once the custom domain is live:
1. Update `<title>` and add a neutral corporate `<link rel="icon">` in `index.html`.
2. Ensure no `ngrace14-dev.github.io` URLs remain in HR candidate emails.
3. Optional: Support pre-filled candidate URLs (`https://assess.yourdomain.com/?email=candidate@example.com`) so candidates land straight on the assessment without typing their email twice.
4. Keep `.nojekyll` at the repository root so GitHub Pages continues serving `index.html` directly without Jekyll transformations.