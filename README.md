# TextEmailExtractor

A fast, zero-dependency, **100% browser-local** online email extractor built with pure static HTML, CSS, and vanilla JavaScript.

**Live Tool:** [https://textemailextractor.com](https://textemailextractor.com)

[![TextEmailExtractor — Free Online Email Extractor](docs/screenshot.png)](https://textemailextractor.com)

## Features

- **100% Browser-Local Privacy:** All parsing and file reading run client-side in JavaScript using the HTML5 `FileReader` API — pasted text and dropped files never leave your device.
- **Multi-File Drag & Drop:** Paste raw text or drop multiple `.txt`, `.csv`, `.html`, `.htm`, `.eml`, `.log`, `.json`, and `.md` files at once.
- **Smart Regex & False-Positive Filtering:**
  - Supports `+` tags, dots, hyphens, underscores, and subdomains.
  - Decodes `mailto:` links (including `%40` / `%2B` and query strings) and HTML entities (`&lt;`, `&gt;`, `&quot;`, `&amp;`), and strips surrounding `< > ( ) , ; .` punctuation.
  - Ignores asset filenames such as `logo@2x.png`, `hero@3x.webp`, `.svg`, `.jpg`, `.css`, `.js`, and `.woff2`.
- **Instant Cleanup & B2B Filters:**
  - Case-insensitive deduplication and lowercase normalization.
  - Sort A–Z or group/sort by domain with a live **Domain Breakdown** view.
  - One-click exclusion of 10 common free email providers (`gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, `icloud.com`, `aol.com`, `live.com`, `msn.com`, `proton.me`, `protonmail.com`).
  - Custom `Only include domains` and `Exclude domains / keywords` filters.
- **Batch Formatting & Export:**
  - Output separators: New Line, Comma, Comma + Space, Semicolon, Pipe, or Custom text.
  - Group output into batches of `N` addresses separated by blank lines.
  - One-click clipboard copy, `.txt` download, and RFC-4180 `.csv` export (`email,domain`).

## Tech Stack

- Pure static `HTML` + `CSS` + `Vanilla JS` (`public/`)
- Zero frameworks, zero build step, zero `node_modules`
- Hosted on **Cloudflare Workers Static Assets** (`cloudflare.config.ts`)

## Run Locally

Serve `public/` with any static file server:

```bash
python3 -m http.server -d public 8080
```

Then open `http://localhost:8080`.

## Self-Hosting on Cloudflare Workers Static Assets

1. Update `domains` in `cloudflare.config.ts` to your own domain (or set `workersDev: true` to test on `*.workers.dev`).
2. Deploy the `public/` directory directly with the official Cloudflare CLI (`cf`):

```bash
cf auth login
cf deploy ./public
```

### Optional Build-Time Analytics Injection

If you want to inject Google Tag Manager / GA4 or Microsoft Clarity at deploy time without committing tracking IDs into `public/`, provide `GTM_ID` and/or `CLARITY_ID` via CI environment variables or a gitignored `.env.local` file, then build `./dist` before deploying:

```bash
node scripts/prepare-deploy.mjs
cf deploy ./dist
```

When `CLARITY_ID` is set, the build script automatically adds `data-clarity-mask="true"` to all sensitive extractor input/output fields.

## Links

- **Live Website:** [https://textemailextractor.com](https://textemailextractor.com)
- **About:** [https://textemailextractor.com/about](https://textemailextractor.com/about)
- **Privacy Policy:** [https://textemailextractor.com/privacy](https://textemailextractor.com/privacy)
- **Terms of Service:** [https://textemailextractor.com/terms](https://textemailextractor.com/terms)

## License

[MIT](LICENSE)
