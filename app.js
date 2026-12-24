/* AWS Certification Study Guide — Lazy Loader, State Machine & Live Filter */
(() => {
  'use strict';

  const inFlight = new Map();
  const skipToggle = new WeakMap();
  const pendingMath = new Set();
  let filterRunId = 0;
  let searchRetryAllowed = true;

  const $ = (id) => document.getElementById(id);
  const btnExpand = $('btn-expand-all');
  const btnCollapse = $('btn-collapse-all');
  const filterInput = $('filter-input');
  const btnClear = $('btn-clear-filter');
  const statusEl = $('status-readout');

  const getPanels = () => Array.from(document.querySelectorAll('details.part-nav[data-src]'));
  const getState = (p) => (p.querySelector('.part-content')?.dataset.state || 'unloaded');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 'S'}`;
  const warnText = (n) => `WARNING: ${plural(n, 'DOMAIN')} FAILED TO LOAD`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function setStatus(text, cls) {
    if (!statusEl) return;
    statusEl.textContent = `[${text}]`;
    statusEl.classList.remove('is-busy', 'is-warning');
    if (cls) statusEl.classList.add(cls);
  }

  function cacheCounts() {
    let loaded = 0, failed = 0;
    const panels = getPanels();
    for (const p of panels) {
      const st = getState(p);
      if (st === 'loaded') loaded += 1;
      else if (st === 'failed') failed += 1;
    }
    return { loaded, failed, total: panels.length };
  }

  function setReadyStatus() {
    const { loaded, failed, total } = cacheCounts();
    if (failed > 0) setStatus(`READY // ${loaded}/${total} DOMAINS CACHED | ${warnText(failed)}`, 'is-warning');
    else setStatus(`READY // ${loaded}/${total} DOMAINS CACHED`);
  }

  function setOpen(el, open) {
    if (!el || el.open === open) return;
    if (el.classList.contains('part-nav')) skipToggle.set(el, open);
    el.open = open;
  }

  function setVisible(el, visible, open) {
    el.classList.toggle('is-hidden', !visible);
    if (typeof open === 'boolean') setOpen(el, open);
  }

  /* MathJax Typesetting & Late-Load Hook */
  function flushMath() {
    const mj = window.MathJax;
    if (!mj || typeof mj.typesetPromise !== 'function') return;
    const targets = new Set(pendingMath);
    document.querySelectorAll('.part-content[data-state="loaded"]').forEach((el) => targets.add(el));
    pendingMath.clear();
    if (targets.size > 0) mj.typesetPromise(Array.from(targets)).catch(() => {});
  }

  function typesetMath(el) {
    if (!el) return;
    const mj = window.MathJax;
    if (mj && typeof mj.typesetPromise === 'function') {
      mj.typesetPromise([el]).catch(() => {});
      return;
    }
    pendingMath.add(el);
    if (mj?.startup?.promise) mj.startup.promise.then(flushMath).catch(() => {});
  }

  function hookMathJax() {
    if (window.MathJax?.startup?.promise) window.MathJax.startup.promise.then(flushMath).catch(() => {});
    const script = $('MathJax-script');
    if (!script) return;
    script.addEventListener('load', () => {
      if (window.MathJax?.startup?.promise) window.MathJax.startup.promise.then(flushMath).catch(() => {});
      else flushMath();
    });
    script.addEventListener('error', () => pendingMath.clear());
  }

  /* Fail-Fast Diagnostics & Lazy Loader */
  function errorHtml(src, domain, reason, isFile) {
    const s = esc(src), d = esc(domain), r = esc(reason);
    if (isFile) {
      return `<div class="load-error" role="alert"><strong>[ERROR] DYNAMIC MODULE FETCH BLOCKED (file://)</strong><br>` +
        `TARGET: <code>${s}</code> (${d})<br>CAUSE: ${r}<br>` +
        `REMEDIATION: Serve over HTTP (<code>python3 -m http.server 8000</code> or GitHub Pages), or open standalone: <a href="${s}">[OPEN ${s}]</a><br>` +
        `RETRY: Collapse and reopen once served over HTTP.</div>`;
    }
    return `<div class="load-error" role="alert"><strong>[ERROR] CONNECTION FAILED — MODULE LOAD ABORTED</strong><br>` +
      `TARGET: <code>${s}</code> (${d})<br>LOG: ${r}<br>` +
      `RETRY: Collapse and reopen this panel to retry, or open standalone: <a href="${s}">[OPEN ${s}]</a></div>`;
  }

  async function loadDomain(panel) {
    const src = panel.dataset.src || '';
    const domain = panel.dataset.domain || src || 'Unknown Domain';
    const content = panel.querySelector('.part-content');
    if (!src || !content) return { ok: false, src, domain, error: 'Missing data-src or .part-content' };
    if (content.dataset.state === 'loaded') return { ok: true, src, domain, cached: true };
    if (inFlight.has(src)) return inFlight.get(src);

    if (window.location.protocol === 'file:') {
      const reason = 'Browser CORS policy blocks fetch() on file:// URLs.';
      content.dataset.state = 'failed';
      content.innerHTML = errorHtml(src, domain, reason, true);
      return { ok: false, src, domain, error: reason };
    }

    content.dataset.state = 'loading';
    content.innerHTML = `<span class="loading-text">[INITIALIZING DATA STREAM: ${esc(src)}...]</span>`;

    const req = (async () => {
      try {
        const res = await fetch(src, { cache: 'default' });
        if (!res.ok) throw new Error(`HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''}`);
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        const extracted = doc.querySelector('.part-content');
        if (!extracted) throw new Error(`Malformed module "${src}": missing ".part-content" wrapper`);
        content.innerHTML = extracted.innerHTML;
        content.dataset.state = 'loaded';
        typesetMath(content);
        return { ok: true, src, domain, cached: false };
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        content.dataset.state = 'failed';
        content.innerHTML = errorHtml(src, domain, reason, false);
        return { ok: false, src, domain, error: reason };
      } finally {
        inFlight.delete(src);
      }
    })();

    inFlight.set(src, req);
    return req;
  }

  async function loadAllUnloaded(retryFailed = true) {
    const panels = getPanels();
    const targets = panels.filter((p) => {
      const st = getState(p);
      return st !== 'loaded' && (retryFailed || st !== 'failed');
    });
    if (targets.length > 0) await Promise.allSettled(targets.map(loadDomain));

    let loadedCount = 0;
    const failedDomains = [];
    for (const p of panels) {
      if (getState(p) === 'loaded') loadedCount += 1;
      else failedDomains.push(p.dataset.domain || p.dataset.src || 'Unknown Domain');
    }
    return { loadedCount, failedDomains, totalCount: panels.length };
  }

  /* Live Multi-Term AND Filter */
  const parseTerms = (val) => val.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchesAll = (text, terms) => {
    const hay = text.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };

  function introText(content) {
    let out = '';
    for (const c of content.children) if (!c.matches('details.section')) out += ' ' + (c.textContent || '');
    return out;
  }

  function resetFilter() {
    searchRetryAllowed = true;
    for (const p of getPanels()) {
      p.classList.remove('is-hidden');
      p.querySelectorAll('details.section, details.nested-accordion').forEach((n) => n.classList.remove('is-hidden'));
    }
    setReadyStatus();
  }

  function applyFilter(terms) {
    let totalMatches = 0, matchedDomains = 0;
    const failedDomains = [];

    for (const panel of getPanels()) {
      const content = panel.querySelector('.part-content');
      if (!content || content.dataset.state !== 'loaded') {
        failedDomains.push(panel.dataset.domain || panel.dataset.src || 'Unknown Domain');
        setVisible(panel, false, false);
        continue;
      }

      const domSum = panel.querySelector(':scope > summary.part-link');
      const domDirect = matchesAll(`${domSum ? domSum.textContent : ''} ${introText(content)}`, terms);
      const sections = Array.from(content.querySelectorAll(':scope > details.section'));
      let domHit = false, domCount = 0;

      for (const sec of sections) {
        const secSum = sec.querySelector(':scope > summary');
        const secTitleHit = matchesAll(secSum ? secSum.textContent || '' : '', terms);
        const subs = Array.from(sec.querySelectorAll('details.nested-accordion'));
        let subHits = 0;

        for (const sub of subs) {
          const hit = matchesAll(sub.textContent || '', terms);
          setVisible(sub, hit, hit);
          if (hit) subHits += 1;
        }

        if (subHits > 0) {
          setVisible(sec, true, true);
          domHit = true;
          domCount += subHits;
        } else if (secTitleHit) {
          setVisible(sec, true, true);
          subs.forEach((s) => setVisible(s, true, false));
          domHit = true;
          domCount += 1;
        } else {
          setVisible(sec, false, false);
        }
      }

      if (domHit) {
        setVisible(panel, true, true);
        totalMatches += domCount;
        matchedDomains += 1;
      } else if (domDirect) {
        setVisible(panel, true, true);
        sections.forEach((sec) => {
          setVisible(sec, true, false);
          sec.querySelectorAll('details.nested-accordion').forEach((s) => setVisible(s, true, false));
        });
        totalMatches += 1;
        matchedDomains += 1;
      } else {
        setVisible(panel, false, false);
      }
    }

    const base = totalMatches === 0
      ? '0 MATCHES FOUND'
      : `${plural(totalMatches, 'MATCH', 'MATCHES')} ACROSS ${plural(matchedDomains, 'DOMAIN')}`;
    if (failedDomains.length > 0) setStatus(`${base} | ${warnText(failedDomains.length)}`, 'is-warning');
    else setStatus(base);
  }

  async function onFilterInput() {
    if (!filterInput) return;
    const runId = ++filterRunId;
    if (parseTerms(filterInput.value).length === 0) return resetFilter();

    const needsFetch = getPanels().some((p) => {
      const st = getState(p);
      return st === 'unloaded' || st === 'loading' || (st === 'failed' && searchRetryAllowed);
    });

    if (needsFetch) {
      const retry = searchRetryAllowed;
      searchRetryAllowed = false;
      setStatus('SCANNING MODULES...', 'is-busy');
      await loadAllUnloaded(retry);
      if (runId !== filterRunId) return;
    }

    const latestTerms = parseTerms(filterInput.value);
    if (latestTerms.length === 0) resetFilter();
    else applyFilter(latestTerms);
  }

  /* Global Controls */
  async function onExpandAll() {
    const panels = getPanels();
    const needsFetch = panels.some((p) => getState(p) !== 'loaded');
    if (btnExpand) btnExpand.disabled = true;

    try {
      let res = { loadedCount: panels.length, failedDomains: [], totalCount: panels.length };
      if (needsFetch) {
        setStatus('LOADING ALL DOMAINS...', 'is-busy');
        res = await loadAllUnloaded(true);
      }

      const terms = filterInput ? parseTerms(filterInput.value) : [];
      if (terms.length > 0) applyFilter(terms);

      for (const p of panels) {
        if (p.classList.contains('is-hidden')) continue;
        setOpen(p, true);
        p.querySelectorAll('details.section, details.nested-accordion').forEach((n) => {
          if (!n.classList.contains('is-hidden')) setOpen(n, true);
        });
      }

      if (terms.length === 0) {
        if (res.failedDomains.length > 0) setStatus(`EXPANDED ${res.loadedCount}/${res.totalCount} DOMAINS | ${warnText(res.failedDomains.length)}`, 'is-warning');
        else setStatus(`ALL ${res.loadedCount} DOMAINS EXPANDED`);
      }
    } finally {
      if (btnExpand) btnExpand.disabled = false;
    }
  }

  function onCollapseAll() {
    for (const p of getPanels()) {
      p.querySelectorAll('details.section, details.nested-accordion').forEach((n) => setOpen(n, false));
      setOpen(p, false);
    }
    const { loaded, failed, total } = cacheCounts();
    if (filterInput && filterInput.value.trim()) setStatus(`ALL PANELS COLLAPSED | FILTER ACTIVE (${loaded}/${total} CACHED)`);
    else if (failed > 0) setStatus(`ALL DOMAINS COLLAPSED | ${warnText(failed)}`, 'is-warning');
    else setStatus(`ALL DOMAINS COLLAPSED // ${loaded}/${total} CACHED`);
  }

  function onClearFilter() {
    filterRunId += 1;
    if (filterInput) filterInput.value = '';
    resetFilter();
  }

  function init() {
    hookMathJax();
    const panels = getPanels();
    if (panels.length === 0) return;

    for (const panel of panels) {
      panel.addEventListener('toggle', () => {
        if (skipToggle.has(panel) && skipToggle.get(panel) === panel.open) {
          skipToggle.delete(panel);
          return;
        }
        skipToggle.delete(panel);
        const noFilter = !filterInput || !filterInput.value.trim();
        if (!panel.open) {
          if (noFilter && inFlight.size === 0) setReadyStatus();
          return;
        }
        const st = getState(panel);
        if (st === 'unloaded' || st === 'failed') {
          loadDomain(panel).then(() => {
            if ((!filterInput || !filterInput.value.trim()) && inFlight.size === 0) setReadyStatus();
          });
        } else if (noFilter && inFlight.size === 0) {
          setReadyStatus();
        }
      });
    }

    btnExpand?.addEventListener('click', onExpandAll);
    btnCollapse?.addEventListener('click', onCollapseAll);
    btnClear?.addEventListener('click', onClearFilter);
    if (filterInput) {
      filterInput.addEventListener('input', onFilterInput);
      filterInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') onClearFilter(); });
    }
    setReadyStatus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
