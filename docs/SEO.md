# SEO for dialsonic.web.app

## Can a Firebase site rank?

Yes. Firebase Hosting serves plain HTML from a CDN, and the landing page (`apps/dashboard/index.html`) is static: every word is in the HTML, with no JavaScript needed to read it.

`web.app` and `firebaseapp.com` are on the Public Suffix List, so `dialsonic.web.app` counts as its own site, the way a custom domain does.

Two things a custom domain would still add:
- a brand-name URL people remember and link to
- a Search Console "Domain" property

To get one later, connect it in Firebase Hosting and keep the canonical tag pointing at whichever URL is primary.

`dialsonic.firebaseapp.com` serves the same files. The `<link rel="canonical">` tag tells Google that `dialsonic.web.app` is the real one.

## What's in place (6 Dec 2026)

**Title and description**
- "DialSonic: AI calling agent & AI receptionist for Android"
- A 150-character description with the main search phrases.

**Visible copy**
- The hero chip says "AI calling agent" and the lede says "AI receptionist and calling agent".
- The FAQ has 9 questions people search for: languages, cold calling and recruiting, Vapi/Retell/Exotel, which phones, cost, data, business use.

**Structured data (JSON-LD)**
- `WebSite`
- `SoftwareApplication`: features, languages, free offer, source code
- `FAQPage`: generated from the visible FAQ, so they always match
- `Organization`: NavyGeeks and its social profiles

There are no fake ratings. Google's app rich result needs real `aggregateRating` or reviews, which can come from Google Play later.

**Crawling**
- `robots.txt` allows everything except `/dashboard/`, which also has `noindex`.
- `sitemap.xml` includes image entries.
- `llms.txt` is a plain summary for AI search tools.

**Icons: a peach sun with a call handset**
- `favicon.svg` for modern browsers, `favicon.ico` (16/32/48) as the fallback.
- `favicon-96.png` and `favicon-48.png` for Google results, which want at least 48 px.
- `apple-touch-icon.png` (180, on plum) for iPhones.
- `site.webmanifest` with 192, 512 and maskable 512 icons.
- To redraw, edit `public/favicon.svg` and regenerate the PNGs; the method is in the git history of this change.

**Speed (Core Web Vitals)**
- Lighthouse on the live site:
  - mobile: 95 performance, 100 accessibility, 100 best practices, 100 SEO; largest paint 2.4 s, no layout shift
  - desktop: 99 / 100 / 100 / 100
- The hero animates with CSS, so it paints without waiting for the script. First paint went from 5.9 s to 1.0–1.3 s.
- `AlloSite.woff2` is a Latin-only cut of the variable font with ROND fixed at 100: 168 KB instead of 947 KB.
- Sections below the first screen use `content-visibility: auto`. Clicking a menu link draws them once so the jump lands correctly, and `scroll-margin-top` keeps titles clear of the menu bar.
- The waveform bars and calculator are built after first paint.
- The background video loads after first paint.
- The hero screenshot has a 540 px `srcset` version.

## What only the owner can do

1. **Google Search Console:**
   - Add a URL-prefix property for `https://dialsonic.web.app/` and choose the HTML tag method.
   - Send the `<meta name="google-site-verification" …>` tag. It goes in `index.html`'s `<head>`, then redeploy and click Verify.
   - Then submit `https://dialsonic.web.app/sitemap.xml` and use URL Inspection → Request indexing.
2. **Bing Webmaster Tools:** it can import the site from Search Console in one step.
3. **Links:** the biggest ranking factor a new site can still move. Link to the site from:
   - the YouTube video description
   - GitHub (repo "Website" field)
   - LinkedIn
   - navygeeks.in
   - Product Hunt
4. **Google Play listing**, when it's live. Its ratings can feed the app rich result.
