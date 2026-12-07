(function () {
  'use strict';

  const FREE_PROVIDERS = new Set([
    'gmail.com',
    'yahoo.com',
    'outlook.com',
    'hotmail.com',
    'icloud.com',
    'aol.com',
    'live.com',
    'msn.com',
    'proton.me',
    'protonmail.com',
  ]);

  const EXCLUDED_TLDS = new Set([
    'png',
    'jpg',
    'jpeg',
    'gif',
    'svg',
    'webp',
    'css',
    'js',
    'mjs',
    'cjs',
    'woff',
    'woff2',
    'ttf',
    'eot',
    'otf',
    'ico',
    'bmp',
    'avif',
    'mp4',
    'mp3',
    'wav',
    'webm',
    'pdf',
    'map',
  ]);

  const SUPPORTED_EXTENSIONS = new Set([
    '.txt',
    '.csv',
    '.html',
    '.htm',
    '.eml',
    '.log',
    '.json',
    '.md',
  ]);

  const SEPARATOR_MAP = {
    newline: '\n',
    comma: ',',
    'comma-space': ', ',
    semicolon: ';',
    pipe: '|',
  };

  const SAMPLE_TEXT = `From: "Sarah Jenkins" <Sarah.Jenkins+sales@AcmeCorp.com>
To: team@acmecorp.com; Marketing <marketing@acmecorp.com>
Cc: <a href="mailto:david.lee%2BVIP%40partner.co.uk?subject=Partnership">David Lee</a>, alice.wong@gmail.com
Reply-To: support@acmecorp.com

Forwarded notes from CRM export:
- Primary contact: (sarah.jenkins+sales@acmecorp.com), secondary: BOB.MILLER@sub.enterprise.io.
- Lead inquiries: jessica_chen@outlook.com; mike.ross@yahoo.com; info@proton.me;
- Newsletter bounces: noreply@acmecorp.com, bounce@example.com
- HTML snippet: &lt;billing@acmecorp.com&gt;, mailto:ops-eu@partner.co.uk
- Non-email assets that should be ignored: logo@2x.png, hero-banner@3x.webp, icon-mail@2x.svg, avatar@2x.jpg, styles@1.4.css, bundle@2.1.js, inter@400.woff2`;

  function preprocessText(text) {
    if (!text) return '';
    return String(text)
      .replace(/&(lt|gt|quot|apos|nbsp|#39|#x27);/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/mailto:([^\s"'<>()[\]]+)/gi, function (_, target) {
        const decoded = target
          .replace(/%40/gi, '@')
          .replace(/%2b/gi, '+');
        return ' ' + decoded;
      });
  }

  function extractRawEmails(text) {
    const processed = preprocessText(text);
    const regex = /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}/g;
    const matches = [];
    let match;

    while ((match = regex.exec(processed)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const prev = start > 0 ? processed[start - 1] : '';
      const next = end < processed.length ? processed[end] : '';

      if (prev === '@') continue;
      if (next && /[@A-Za-z0-9-]/.test(next)) continue;

      const atIdx = match[0].indexOf('@');
      if (atIdx === -1) continue;

      const local = match[0].slice(0, atIdx).replace(/^\.+/, '');
      const domain = match[0].slice(atIdx + 1);

      if (!local || local.length > 64 || local.endsWith('.') || local.includes('..')) {
        continue;
      }
      if (!domain || domain.length > 253 || local.length + 1 + domain.length > 254) {
        continue;
      }

      const lastDot = domain.lastIndexOf('.');
      const tld = lastDot !== -1 ? domain.slice(lastDot + 1).toLowerCase() : '';
      if (!tld || EXCLUDED_TLDS.has(tld)) {
        continue;
      }

      matches.push(local + '@' + domain);
    }

    return matches;
  }

  function parseTokenList(input) {
    if (!input) return [];
    return String(input)
      .split(',')
      .map(function (token) {
        return token.trim().toLowerCase().replace(/^@+/, '');
      })
      .filter(Boolean);
  }

  function compareStr(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function formatOutput(emails, separator, customSeparator, chunkSize) {
    if (!emails || emails.length === 0) return '';
    const sep =
      separator === 'custom'
        ? customSeparator !== undefined && customSeparator !== null
          ? String(customSeparator)
          : ''
        : SEPARATOR_MAP[separator] !== undefined
          ? SEPARATOR_MAP[separator]
          : '\n';

    const chunk = Math.max(0, parseInt(chunkSize, 10) || 0);
    if (chunk > 0 && emails.length > chunk) {
      const groups = [];
      for (let i = 0; i < emails.length; i += chunk) {
        groups.push(emails.slice(i, i + chunk).join(sep));
      }
      return groups.join('\n\n');
    }
    return emails.join(sep);
  }

  function processEmails(rawText, options) {
    const opts = Object.assign(
      {
        removeDuplicates: true,
        lowercase: true,
        sortAZ: false,
        sortByDomain: false,
        excludeFreeProviders: false,
        includeDomains: '',
        excludeKeywords: '',
        separator: 'newline',
        customSeparator: '',
        chunkSize: 0,
      },
      options || {}
    );

    const rawMatches = extractRawEmails(rawText);
    const includeList = parseTokenList(opts.includeDomains);
    const excludeList = parseTokenList(opts.excludeKeywords);

    const filtered = [];
    for (let i = 0; i < rawMatches.length; i++) {
      const candidate = opts.lowercase ? rawMatches[i].toLowerCase() : rawMatches[i];
      const lower = candidate.toLowerCase();
      const domain = lower.slice(lower.indexOf('@') + 1);

      if (opts.excludeFreeProviders && FREE_PROVIDERS.has(domain)) {
        continue;
      }

      if (
        includeList.length > 0 &&
        !includeList.some(function (d) {
          return domain === d || domain.endsWith('.' + d);
        })
      ) {
        continue;
      }

      if (
        excludeList.length > 0 &&
        excludeList.some(function (kw) {
          return lower.includes(kw);
        })
      ) {
        continue;
      }

      filtered.push(candidate);
    }

    const seen = new Set();
    const uniqueEmails = [];
    for (let i = 0; i < filtered.length; i++) {
      const key = filtered[i].toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueEmails.push(filtered[i]);
      }
    }

    const results = opts.removeDuplicates ? uniqueEmails.slice() : filtered.slice();

    if (opts.sortByDomain || opts.sortAZ) {
      results.sort(function (a, b) {
        const al = a.toLowerCase();
        const bl = b.toLowerCase();
        const aAt = al.indexOf('@');
        const bAt = bl.indexOf('@');
        const aDom = al.slice(aAt + 1);
        const bDom = bl.slice(bAt + 1);

        if (opts.sortByDomain) {
          const domCmp = compareStr(aDom, bDom);
          if (domCmp !== 0) return domCmp;
          if (opts.sortAZ) {
            return compareStr(al.slice(0, aAt), bl.slice(0, bAt));
          }
          return 0;
        }
        return compareStr(al, bl);
      });
    }

    const domainCounts = new Map();
    for (let i = 0; i < results.length; i++) {
      const lower = results[i].toLowerCase();
      const dom = lower.slice(lower.indexOf('@') + 1);
      domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
    }

    const domainBreakdown = Array.from(domainCounts.entries())
      .map(function (entry) {
        return { domain: entry[0], count: entry[1] };
      })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return compareStr(a.domain, b.domain);
      });

    const formattedOutput = formatOutput(
      results,
      opts.separator,
      opts.customSeparator,
      opts.chunkSize
    );

    return {
      results: results,
      formattedOutput: formattedOutput,
      totalFound: filtered.length,
      uniqueCount: uniqueEmails.length,
      uniqueDomains: domainBreakdown.length,
      domainBreakdown: domainBreakdown,
    };
  }

  function escapeCsvField(value) {
    const str = value === undefined || value === null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function generateCsv(emails) {
    const rows = ['email,domain'];
    if (emails && emails.length > 0) {
      for (let i = 0; i < emails.length; i++) {
        const email = String(emails[i]);
        const atIdx = email.indexOf('@');
        const domain = atIdx !== -1 ? email.slice(atIdx + 1) : '';
        rows.push(escapeCsvField(email) + ',' + escapeCsvField(domain));
      }
    }
    return rows.join('\r\n') + '\r\n';
  }

  function countLines(text) {
    if (!text) return 0;
    let lines = 1;
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) lines++;
    }
    return lines;
  }

  function initApp() {
    const inputEl = document.getElementById('input-text');
    if (!inputEl) return;

    const outputEl = document.getElementById('output-text');
    const inputMetaEl = document.getElementById('input-meta');
    const statusNoteEl = document.getElementById('status-note');
    const dropzoneEl = document.getElementById('dropzone');
    const inputPanelEl = document.getElementById('input-panel');
    const fileInputEl = document.getElementById('file-input');
    const fileBadgesEl = document.getElementById('file-badges');

    const loadSampleBtn = document.getElementById('btn-sample');
    const clearBtn = document.getElementById('btn-clear');
    const copyBtn = document.getElementById('btn-copy');
    const downloadTxtBtn = document.getElementById('btn-download-txt');
    const downloadCsvBtn = document.getElementById('btn-download-csv');

    const optDedupe = document.getElementById('opt-dedupe');
    const optLowercase = document.getElementById('opt-lowercase');
    const optSortAZ = document.getElementById('opt-sort-az');
    const optSortDomain = document.getElementById('opt-sort-domain');
    const optExcludeFree = document.getElementById('opt-exclude-free');
    const optSeparator = document.getElementById('opt-separator');
    const optCustomSeparator = document.getElementById('opt-custom-separator');
    const optChunkSize = document.getElementById('opt-chunk-size');
    const optIncludeDomains = document.getElementById('opt-include-domains');
    const optExcludeKeywords = document.getElementById('opt-exclude-keywords');

    const statTotalEl = document.getElementById('stat-total');
    const statUniqueEl = document.getElementById('stat-unique');
    const statDomainsEl = document.getElementById('stat-domains');
    const domainListEl = document.getElementById('domain-list');
    const domainEmptyEl = document.getElementById('domain-empty');

    let uploadedFiles = [];
    let nextFileId = 1;
    let lastResult = processEmails('', {});
    let debounceTimer = null;
    let copyResetTimer = null;

    function showStatus(msg) {
      if (!statusNoteEl) return;
      if (!msg) {
        statusNoteEl.textContent = '';
        statusNoteEl.hidden = true;
      } else {
        statusNoteEl.textContent = msg;
        statusNoteEl.hidden = false;
      }
    }

    function getCombinedText() {
      if (uploadedFiles.length === 0) return inputEl.value;
      const parts = [];
      if (inputEl.value) parts.push(inputEl.value);
      for (let i = 0; i < uploadedFiles.length; i++) {
        if (uploadedFiles[i].text) parts.push(uploadedFiles[i].text);
      }
      return parts.join('\n');
    }

    function readOptions() {
      return {
        removeDuplicates: optDedupe.checked,
        lowercase: optLowercase.checked,
        sortAZ: optSortAZ.checked,
        sortByDomain: optSortDomain.checked,
        excludeFreeProviders: optExcludeFree.checked,
        includeDomains: optIncludeDomains.value,
        excludeKeywords: optExcludeKeywords.value,
        separator: optSeparator.value,
        customSeparator: optCustomSeparator.value,
        chunkSize: optChunkSize.value,
      };
    }

    function renderDomainBreakdown(breakdown) {
      domainListEl.innerHTML = '';
      if (!breakdown || breakdown.length === 0) {
        domainEmptyEl.hidden = false;
        domainListEl.hidden = true;
        return;
      }
      domainEmptyEl.hidden = true;
      domainListEl.hidden = false;

      const maxCount = breakdown[0].count || 1;
      const limit = Math.min(breakdown.length, 50);
      const frag = document.createDocumentFragment();

      for (let i = 0; i < limit; i++) {
        const item = breakdown[i];
        const li = document.createElement('li');
        li.className = 'domain-row';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'domain-name';
        nameSpan.textContent = item.domain;
        nameSpan.title = item.domain;

        const track = document.createElement('span');
        track.className = 'domain-bar-track';
        const fill = document.createElement('span');
        fill.className = 'domain-bar-fill';
        fill.style.display = 'block';
        fill.style.width = Math.max(8, Math.round((item.count / maxCount) * 100)) + '%';
        track.appendChild(fill);

        const countSpan = document.createElement('span');
        countSpan.className = 'domain-count';
        countSpan.textContent = item.count.toLocaleString();

        li.appendChild(nameSpan);
        li.appendChild(track);
        li.appendChild(countSpan);
        frag.appendChild(li);
      }

      domainListEl.appendChild(frag);
    }

    function updateMeta(text) {
      const chars = text.length;
      const lines = countLines(text);
      const filesSuffix =
        uploadedFiles.length > 0
          ? ' · ' + uploadedFiles.length + (uploadedFiles.length === 1 ? ' file' : ' files')
          : '';
      inputMetaEl.textContent =
        chars.toLocaleString() +
        ' ' +
        (chars === 1 ? 'char' : 'chars') +
        ' · ' +
        lines.toLocaleString() +
        ' ' +
        (lines === 1 ? 'line' : 'lines') +
        filesSuffix;
    }

    function runExtraction() {
      const text = getCombinedText();
      updateMeta(text);
      lastResult = processEmails(text, readOptions());

      outputEl.value = lastResult.formattedOutput;
      statTotalEl.textContent = lastResult.totalFound.toLocaleString();
      statUniqueEl.textContent = lastResult.uniqueCount.toLocaleString();
      statDomainsEl.textContent = lastResult.uniqueDomains.toLocaleString();
      renderDomainBreakdown(lastResult.domainBreakdown);

      const hasOutput = lastResult.results.length > 0;
      copyBtn.disabled = !hasOutput;
      downloadTxtBtn.disabled = !hasOutput;
      downloadCsvBtn.disabled = !hasOutput;
    }

    function scheduleExtraction(immediate) {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      const totalLen =
        inputEl.value.length +
        uploadedFiles.reduce(function (sum, f) {
          return sum + f.text.length;
        }, 0);

      if (immediate || totalLen <= 20000) {
        runExtraction();
      } else {
        updateMeta(getCombinedText());
        debounceTimer = setTimeout(runExtraction, 120);
      }
    }

    function renderFileBadges() {
      fileBadgesEl.innerHTML = '';
      if (uploadedFiles.length === 0) {
        fileBadgesEl.hidden = true;
        return;
      }
      fileBadgesEl.hidden = false;
      const frag = document.createDocumentFragment();

      for (let i = 0; i < uploadedFiles.length; i++) {
        const file = uploadedFiles[i];
        const badge = document.createElement('span');
        badge.className = 'file-badge';

        const nameEl = document.createElement('span');
        nameEl.className = 'file-badge-name';
        nameEl.textContent = file.name;
        nameEl.title = file.name;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'file-badge-remove';
        removeBtn.setAttribute('aria-label', 'Remove file ' + file.name);
        removeBtn.textContent = '×';
        removeBtn.dataset.fileId = String(file.id);

        badge.appendChild(nameEl);
        badge.appendChild(removeBtn);
        frag.appendChild(badge);
      }

      fileBadgesEl.appendChild(frag);
    }

    function isSupportedFile(file) {
      const name = file.name || '';
      const dotIdx = name.lastIndexOf('.');
      const ext = dotIdx !== -1 ? name.slice(dotIdx).toLowerCase() : '';
      if (ext && SUPPORTED_EXTENSIONS.has(ext)) return true;
      if (
        !ext &&
        file.type &&
        (file.type.startsWith('text/') || file.type === 'application/json')
      ) {
        return true;
      }
      return false;
    }

    function handleFiles(fileList) {
      if (!fileList || fileList.length === 0) return;
      showStatus('');
      const rejected = [];

      Array.from(fileList).forEach(function (file) {
        if (!isSupportedFile(file)) {
          rejected.push(file.name);
          return;
        }
        const reader = new FileReader();
        reader.onload = function (ev) {
          uploadedFiles.push({
            id: nextFileId++,
            name: file.name,
            size: file.size,
            text: typeof ev.target.result === 'string' ? ev.target.result : '',
          });
          renderFileBadges();
          scheduleExtraction(true);
        };
        reader.onerror = function () {
          showStatus('Could not read file: ' + file.name);
        };
        reader.readAsText(file);
      });

      if (rejected.length > 0) {
        showStatus(
          'Skipped unsupported file(s): ' +
            rejected.join(', ') +
            '. Supported formats: .txt, .csv, .html, .htm, .eml, .log, .json, .md'
        );
      }
    }

    function triggerDownload(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
    }

    function showCopiedState() {
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyBtn.textContent = 'Copied!';
      copyBtn.classList.add('is-copied');
      copyResetTimer = setTimeout(function () {
        copyBtn.textContent = 'Copy Results';
        copyBtn.classList.remove('is-copied');
      }, 1800);
    }

    function copyResults() {
      if (!outputEl.value) return;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard
          .writeText(outputEl.value)
          .then(showCopiedState)
          .catch(function () {
            outputEl.select();
            document.execCommand('copy');
            showCopiedState();
          });
      } else {
        outputEl.select();
        document.execCommand('copy');
        showCopiedState();
      }
    }

    inputEl.addEventListener('input', function () {
      scheduleExtraction(false);
    });

    [optDedupe, optLowercase, optSortAZ, optSortDomain, optExcludeFree].forEach(function (el) {
      el.addEventListener('change', function () {
        scheduleExtraction(true);
      });
    });

    optSeparator.addEventListener('change', function () {
      const isCustom = optSeparator.value === 'custom';
      optCustomSeparator.hidden = !isCustom;
      if (isCustom) optCustomSeparator.focus();
      scheduleExtraction(true);
    });

    [optCustomSeparator, optChunkSize, optIncludeDomains, optExcludeKeywords].forEach(
      function (el) {
        el.addEventListener('input', function () {
          scheduleExtraction(true);
        });
      }
    );

    loadSampleBtn.addEventListener('click', function () {
      showStatus('');
      inputEl.value = SAMPLE_TEXT;
      scheduleExtraction(true);
    });

    clearBtn.addEventListener('click', function () {
      showStatus('');
      inputEl.value = '';
      uploadedFiles = [];
      fileInputEl.value = '';
      renderFileBadges();
      scheduleExtraction(true);
    });

    fileBadgesEl.addEventListener('click', function (ev) {
      const btn = ev.target.closest('.file-badge-remove');
      if (!btn) return;
      const id = parseInt(btn.dataset.fileId, 10);
      uploadedFiles = uploadedFiles.filter(function (f) {
        return f.id !== id;
      });
      renderFileBadges();
      scheduleExtraction(true);
    });

    fileInputEl.addEventListener('change', function () {
      handleFiles(fileInputEl.files);
      fileInputEl.value = '';
    });

    let dragDepth = 0;
    const dropTarget = inputPanelEl || dropzoneEl;

    ['dragenter', 'dragover'].forEach(function (eventName) {
      dropTarget.addEventListener(eventName, function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (eventName === 'dragenter') dragDepth++;
        dropzoneEl.classList.add('is-dragover');
      });
    });

    dropTarget.addEventListener('dragleave', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        dropzoneEl.classList.remove('is-dragover');
      }
    });

    dropTarget.addEventListener('drop', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      dragDepth = 0;
      dropzoneEl.classList.remove('is-dragover');
      if (ev.dataTransfer && ev.dataTransfer.files) {
        handleFiles(ev.dataTransfer.files);
      }
    });

    copyBtn.addEventListener('click', copyResults);

    downloadTxtBtn.addEventListener('click', function () {
      if (!lastResult.formattedOutput) return;
      triggerDownload(
        lastResult.formattedOutput + '\n',
        'extracted-emails.txt',
        'text/plain;charset=utf-8'
      );
    });

    downloadCsvBtn.addEventListener('click', function () {
      if (!lastResult.results.length) return;
      triggerDownload(
        generateCsv(lastResult.results),
        'extracted-emails.csv',
        'text/csv;charset=utf-8'
      );
    });

    optCustomSeparator.hidden = optSeparator.value !== 'custom';
    scheduleExtraction(true);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initApp);
    } else {
      initApp();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      FREE_PROVIDERS: FREE_PROVIDERS,
      EXCLUDED_TLDS: EXCLUDED_TLDS,
      SUPPORTED_EXTENSIONS: SUPPORTED_EXTENSIONS,
      SAMPLE_TEXT: SAMPLE_TEXT,
      preprocessText: preprocessText,
      extractRawEmails: extractRawEmails,
      formatOutput: formatOutput,
      processEmails: processEmails,
      escapeCsvField: escapeCsvField,
      generateCsv: generateCsv,
    };
  }
})();
