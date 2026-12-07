import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');
const ENV_LOCAL = path.join(ROOT, '.env.local');
const PAGES = ['index.html', 'about.html', 'privacy.html', 'terms.html'];
const SENSITIVE_IDS = [
  'input-text',
  'file-badges',
  'opt-include-domains',
  'opt-exclude-keywords',
  'output-text',
  'domain-list',
];

function loadDotEnvLocal() {
  if (!fs.existsSync(ENV_LOCAL)) return;
  const raw = fs.readFileSync(ENV_LOCAL, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function replaceExactlyOnce(str, searchValue, replacement, label) {
  const idx = str.indexOf(searchValue);
  if (idx === -1) {
    throw new Error(`Missing expected anchor "${label}"`);
  }
  return str.slice(0, idx) + replacement + str.slice(idx + searchValue.length);
}

function injectGtm(html, gtmId, file) {
  let out = html.replace(
    /\n?\s*<!-- Google Analytics 4 \(GA4\) Placeholder[\s\S]*?-->\s*/g,
    '\n'
  );

  if (gtmId.startsWith('GTM-')) {
    const headSnippet =
      '  <!-- Google Tag Manager -->\n' +
      '  <script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({\'gtm.start\':\n' +
      '  new Date().getTime(),event:\'gtm.js\'});var f=d.getElementsByTagName(s)[0],\n' +
      '  j=d.createElement(s),dl=l!=\'dataLayer\'?\'&l=\'+l:\'\';j.async=true;j.src=\n' +
      `  'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);\n` +
      `  })(window,document,'script','dataLayer','${gtmId}');</script>\n` +
      '  <!-- End Google Tag Manager -->\n' +
      '</head>';

    const bodySnippet =
      '<body>\n' +
      '  <!-- Google Tag Manager (noscript) -->\n' +
      `  <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${gtmId}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>\n` +
      '  <!-- End Google Tag Manager (noscript) -->';

    out = replaceExactlyOnce(out, '</head>', headSnippet, `${file}: </head>`);
    out = replaceExactlyOnce(out, '<body>', bodySnippet, `${file}: <body>`);
  } else {
    const gtagSnippet =
      '  <!-- Google Analytics 4 (GA4) -->\n' +
      `  <script async src="https://www.googletagmanager.com/gtag/js?id=${gtmId}"></script>\n` +
      '  <script>\n' +
      '    window.dataLayer = window.dataLayer || [];\n' +
      '    function gtag(){dataLayer.push(arguments);}\n' +
      '    gtag(\'js\', new Date());\n' +
      `    gtag('config', '${gtmId}');\n` +
      '  </script>\n' +
      '</head>';

    out = replaceExactlyOnce(out, '</head>', gtagSnippet, `${file}: </head>`);
  }

  return out;
}

function injectClarity(html, clarityId, file) {
  let out = html.replace(
    /\n?\s*<!-- Microsoft Clarity Placeholder[\s\S]*?-->\s*/g,
    '\n'
  );

  const claritySnippet =
    '\n  <!-- Microsoft Clarity -->\n' +
    '  <script>\n' +
    '    (function(c,l,a,r,i,t,y){\n' +
    '      c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};\n' +
    '      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;\n' +
    '      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);\n' +
    `    })(window, document, "clarity", "script", "${clarityId}");\n` +
    '  </script>\n' +
    '</body>';

  out = replaceExactlyOnce(out, '</body>', claritySnippet, `${file}: </body>`);

  if (file === 'index.html') {
    for (const id of SENSITIVE_IDS) {
      const re = new RegExp(`(<[a-z]+\\b[^>]*\\bid="${id}"[^>]*?)(/?>)`);
      if (!re.test(out)) {
        throw new Error(`Missing sensitive element #${id} in ${file}`);
      }
      out = out.replace(re, (_, prefix, close) => {
        if (prefix.includes('data-clarity-mask=')) return prefix + close;
        return `${prefix} data-clarity-mask="true"${close}`;
      });
    }
    const maskCount = (out.match(/data-clarity-mask="true"/g) || []).length;
    if (maskCount !== SENSITIVE_IDS.length) {
      throw new Error(
        `Expected ${SENSITIVE_IDS.length} data-clarity-mask="true" attributes, got ${maskCount}`
      );
    }
  }

  return out;
}

function main() {
  const skipDotenv = process.argv.includes('--no-dotenv');
  if (!skipDotenv) {
    loadDotEnvLocal();
  }

  const gtmId = (process.env.GTM_ID || '').trim();
  const clarityId = (process.env.CLARITY_ID || '').trim();

  if (gtmId && !/^(GTM|G|GT)-[A-Za-z0-9]+$/.test(gtmId)) {
    throw new Error('Invalid GTM_ID format (expected GTM-..., G-..., or GT-...)');
  }
  if (clarityId && !/^[A-Za-z0-9_-]{4,32}$/.test(clarityId)) {
    throw new Error('Invalid CLARITY_ID format');
  }

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.cpSync(PUBLIC_DIR, DIST_DIR, { recursive: true });

  if (gtmId || clarityId) {
    for (const file of PAGES) {
      const filePath = path.join(DIST_DIR, file);
      let html = fs.readFileSync(filePath, 'utf8');
      if (gtmId) html = injectGtm(html, gtmId, file);
      if (clarityId) html = injectClarity(html, clarityId, file);
      fs.writeFileSync(filePath, html, 'utf8');
    }
  }

  console.log(
    `Prepared ./dist (GTM: ${gtmId ? 'enabled' : 'disabled'}, Clarity: ${clarityId ? 'enabled' : 'disabled'})`
  );
}

main();
