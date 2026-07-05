// ============================================================
// UTIQ DETECTOR - Content Script
// Détecte Utiq via :
//   1. Interception fetch / XHR / sendBeacon
//   2. Scan DOM (scripts, iframes, pixels)
//   3. Résolution CNAME via DNS-over-HTTPS
//      → remonte les sous-domaines CNAME au background pour blocage dynamique
// ============================================================

(function () {
  'use strict';
  if (window.__utiqDetectorInstalled) return;
  window.__utiqDetectorInstalled = true;

  // ---- Patterns de détection ----
  const UTIQ_URL_PATTERNS = [
    /[\/\.\-_]utiq[\/\.\-_:]/i,   // utiq entouré de séparateurs
    /^https?:\/\/utiq\./i,        // sous-domaine utiq.*
    /\.utiq\./i,                  // *.utiq.*
    /utiq\./i,                    // utiq.*
    /utiqcontent\.com/i,
    /utiq\.com/i,
    /utiq\.net/i,
    /utiq\.io/i,
    /[?&]utiq[_\-=]/i,             // query param ?utiq_id=...
    /\/utiq[_\-\/]/i               // path /utiq_...
  ];

  // Pour la détection CNAME : on cherche "utiq" dans la cible résolue
  const UTIQ_CNAME_PATTERNS = [/utiq/i];

  const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';

  const reported = new Set();

  // ============================================================
  // Utilitaires
  // ============================================================
  function isUtiqUrl(url) {
    const s = String(url || '');
    return UTIQ_URL_PATTERNS.some(p => p.test(s));
  }

  function report(type, value, extra = {}) {
    const key = `${type}:${value}`;
    if (reported.has(key)) return;
    reported.add(key);
    chrome.runtime.sendMessage({
      type: 'UTIQ_DETECTED',
      detail: { type, value, ...extra, ts: Date.now() }
    }).catch(() => {});
  }

  function reportCnameBlocking(originalDomain, cnameTarget, chain) {
    // Demande au background de bloquer ce sous-domaine dynamiquement
    chrome.runtime.sendMessage({
      type: 'UTIQ_CNAME_FOUND',
      originalDomain,
      cnameTarget,
      chain
    }).catch(() => {});
    report('cname', cnameTarget, { originalDomain, chain });
  }

  // ============================================================
  // 1. Interception fetch()
  // ============================================================
  const _fetch = window.fetch;
  window.fetch = function (...args) {
    const url = String(args[0]?.url ?? args[0] ?? '');
    if (isUtiqUrl(url)) report('network_fetch', url);
    return _fetch.apply(this, args);
  };

  // ============================================================
  // 2. Interception XHR
  // ============================================================
  const _XHR = window.XMLHttpRequest;
  class PatchedXHR extends _XHR {
    open(method, url, ...rest) {
      if (isUtiqUrl(String(url))) report('network_xhr', String(url));
      return super.open(method, url, ...rest);
    }
  }
  window.XMLHttpRequest = PatchedXHR;

  // ============================================================
  // 3. Interception sendBeacon
  // ============================================================
  const _beacon = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = function (url, ...rest) {
    if (isUtiqUrl(String(url))) report('network_beacon', String(url));
    return _beacon(url, ...rest);
  };

  // ============================================================
  // 4. Scan DOM
  // ============================================================
  function scanNode(node) {
    if (!node?.tagName) return;
    const tag = node.tagName.toUpperCase();
    const src = node.src || node.href || '';
    if (tag === 'SCRIPT') {
      if (isUtiqUrl(src)) report('dom_script', src);
      const inline = node.textContent || '';
      if (/utiq/i.test(inline) && !src) report('dom_script_inline', 'inline-script', { snippet: inline.slice(0, 200) });
    }
    if (tag === 'IFRAME' && isUtiqUrl(src)) report('dom_iframe', src);
    if (tag === 'IMG' && isUtiqUrl(src)) report('dom_pixel', src);
    if (tag === 'LINK' && isUtiqUrl(src)) report('dom_link', src);
  }

  function scanAll() {
    document.querySelectorAll('script,iframe,img,link').forEach(scanNode);
  }

  const observer = new MutationObserver(muts => {
    for (const m of muts) {
      m.addedNodes.forEach(n => {
        if (n.nodeType !== 1) return;
        scanNode(n);
        n.querySelectorAll?.('script,iframe,img,link').forEach(scanNode);
      });
    }
  });

  function startObserver() {
    scanAll();
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  // ============================================================
  // 5. Résolution CNAME via DNS-over-HTTPS (Cloudflare)
  //
  // Stratégie :
  //   - On construit une liste de sous-domaines à sonder
  //   - Pour chaque sous-domaine, on résout les CNAME
  //   - Si le CNAME (ou une chaîne de CNAME) contient "utiq"
  //     → on remonte originalDomain au background pour blocage dynamique
  // ============================================================
  async function resolveCNAME(hostname) {
    try {
      const resp = await _fetch(
        `${DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=CNAME`,
        { headers: { Accept: 'application/dns-json' } }
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.Answer || [])
        .filter(r => r.type === 5)
        .map(r => r.data.replace(/\.$/, '').toLowerCase());
    } catch {
      return [];
    }
  }

  async function checkDNS() {
    const host = location.hostname;
    if (!host || host === 'localhost' || /^\d+\.\d+/.test(host)) return;

    // Extrait le domaine de base (ex: none.fr depuis www.none.fr)
    const parts = host.split('.');
    const baseDomain = parts.length >= 2
      ? parts.slice(-2).join('.')
      : host;

    // Liste des sous-domaines courants à tester
    const candidates = [
      host,
      `utiq.${baseDomain}`,          // ← le plus probable (none.fr → utiq.none.fr)
      `id.${baseDomain}`,
      `cdn.${baseDomain}`,
      `js.${baseDomain}`,
      `pixel.${baseDomain}`,
      `tracking.${baseDomain}`,
      `tag.${baseDomain}`,
      `consent.${baseDomain}`,
      `data.${baseDomain}`,
      `api.${baseDomain}`,
      `static.${baseDomain}`,
    ].filter((d, i, arr) => arr.indexOf(d) === i); // déduplique

    for (const candidate of candidates) {
      const cnames = await resolveCNAME(candidate);
      for (const cname of cnames) {
        if (UTIQ_CNAME_PATTERNS.some(p => p.test(cname))) {
          reportCnameBlocking(candidate, cname, `${candidate} → ${cname}`);
          continue;
        }
        // Résolution de 2ème niveau (CNAME chain)
        const cnames2 = await resolveCNAME(cname);
        for (const cname2 of cnames2) {
          if (UTIQ_CNAME_PATTERNS.some(p => p.test(cname2))) {
            reportCnameBlocking(candidate, cname2, `${candidate} → ${cname} → ${cname2}`);
          }
        }
      }
    }
  }

  // Lance le scan DNS après chargement complet,
  // sauf si l'utilisateur a désactivé la recherche DNS Cloudflare
  function maybeCheckDNS() {
    chrome.storage.local.get({ dohEnabled: true }, ({ dohEnabled }) => {
      if (dohEnabled) checkDNS();
    });
  }

  if (document.readyState === 'complete') {
    maybeCheckDNS();
  } else {
    window.addEventListener('load', maybeCheckDNS);
  }

  // ============================================================
  // 6. Message RESCAN depuis popup
  // ============================================================
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'RESCAN') {
      reported.clear();
      scanAll();
      maybeCheckDNS();
    }
  });

})();
