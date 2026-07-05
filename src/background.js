// ============================================================
// UTIQ DETECTOR & BLOCKER - Background Service Worker v1.3
// ============================================================
//
// Strategy:
//  - urlFilter statiques  (block_rules.json) pour domaines exacts
//  - regexFilter simples  (dynamiques)       pour "hostname contenant utiq"
//  - urlFilter dynamiques (par domaine)      pour CNAME spécifiques
// ============================================================

const RESOURCE_TYPES = [
  'script', 'xmlhttprequest', 'image', 'sub_frame', 'other', 'media', 'websocket', 'stylesheet', 'font', 'ping'
];

// Règles dynamiques permanentes - regex RE2-compatibles SIMPLES
// Testées et validées : pas de quantificateurs imbriqués
const PERMANENT_RULES = [
  {
    // "utiqcontent.com" n'importe où dans l'URL
    id: 101,
    priority: 2,
    action: { type: 'block' },
    condition: {
      regexFilter: 'utiqcontent\\.com',
      isUrlFilterCaseSensitive: false,
      resourceTypes: RESOURCE_TYPES
    }
  },
  {
    // Hostname commençant par "utiq." → ex: utiq.none.fr
    // Matche "://utiq." dans l'URL
    id: 102,
    priority: 2,
    action: { type: 'block' },
    condition: {
      regexFilter: '://utiq\\.',
      isUrlFilterCaseSensitive: false,
      resourceTypes: RESOURCE_TYPES
    }
  },
  {
    // Sous-domaine contenant "utiq" suivi d'un point : "id-utiq.", "utiq-", etc.
    // Matche "://[chars]utiq[chars]." dans le hostname
    id: 103,
    priority: 2,
    action: { type: 'block' },
    condition: {
      regexFilter: '://[a-z0-9-]*utiq[a-z0-9-]*\\.',
      isUrlFilterCaseSensitive: false,
      resourceTypes: RESOURCE_TYPES
    }
  },
  {
    // utiq.com ou utiq.net ou utiq.io dans le hostname
    id: 104,
    priority: 2,
    action: { type: 'block' },
    condition: {
      regexFilter: 'utiq\\.(com|net|io)',
      isUrlFilterCaseSensitive: false,
      resourceTypes: RESOURCE_TYPES
    }
  }
];

const PERMANENT_RULE_IDS = PERMANENT_RULES.map(r => r.id);

// Domaines CNAME spécifiques ajoutés dynamiquement
let nextDomainRuleId = 200;
const domainRuleMap = new Map(); // domain → ruleId

// Tab state
const tabState = {};

// ============================================================
// INIT
// ============================================================
chrome.runtime.onInstalled.addListener(async () => {
  const { blockingEnabled } = await chrome.storage.local.get({ blockingEnabled: false });
  await applyAllRules(blockingEnabled);
  console.log('[Utiq] Installed v1.1. Blocking:', blockingEnabled);
});

chrome.runtime.onStartup.addListener(async () => {
  const { blockingEnabled } = await chrome.storage.local.get({ blockingEnabled: false });
  await applyAllRules(blockingEnabled);
});

// ============================================================
// APPLICATION DES RÈGLES
// ============================================================
async function applyAllRules(enabled) {
  // 1. Ruleset statique
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets(
      enabled
        ? { enableRulesetIds: ['utiq_block_rules'], disableRulesetIds: [] }
        : { enableRulesetIds: [], disableRulesetIds: ['utiq_block_rules'] }
    );
  } catch (e) {
    console.warn('[Utiq] Static ruleset:', e.message);
  }

  // 2. Règles dynamiques
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const existingIds = existing.map(r => r.id);

  if (!enabled) {
    if (existingIds.length) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existingIds, addRules: []
      });
      console.log('[Utiq] All dynamic rules removed');
    }
    return;
  }

  // Ajoute les règles permanentes manquantes
  const presentIds = new Set(existingIds);
  const toAdd = PERMANENT_RULES.filter(r => !presentIds.has(r.id));

  // Ajoute les règles domaine manquantes
  for (const [domain, id] of domainRuleMap) {
    if (!presentIds.has(id)) {
      toAdd.push(makeDomainRule(id, domain));
    }
  }

  if (!toAdd.length) {
    console.log('[Utiq] All rules already present');
    return;
  }

  // Ajoute une à une pour isoler les erreurs
  for (const rule of toAdd) {
    try {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [], addRules: [rule]
      });
      console.log(`[Utiq] Rule ${rule.id} added:`,
        rule.condition.regexFilter || rule.condition.urlFilter);
    } catch (e) {
      console.error(`[Utiq] Rule ${rule.id} FAILED:`, e.message,
        '→', rule.condition.regexFilter || rule.condition.urlFilter);
    }
  }
}

function makeDomainRule(id, domain) {
  return {
    id,
    priority: 3,
    action: { type: 'block' },
    condition: { urlFilter: `||${domain}^`, resourceTypes: RESOURCE_TYPES }
  };
}

// ============================================================
// BLOCAGE SPÉCIFIQUE (CNAME)
// ============================================================
async function blockSpecificDomain(domain) {
  domain = domain.toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (domainRuleMap.has(domain)) return;

  const id = nextDomainRuleId++;
  domainRuleMap.set(domain, id);

  const { blockingEnabled } = await chrome.storage.local.get({ blockingEnabled: false });
  if (!blockingEnabled) return;

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [], addRules: [makeDomainRule(id, domain)]
    });
    console.log('[Utiq] CNAME domain blocked:', domain);
  } catch (e) {
    console.warn('[Utiq] CNAME block failed:', domain, e.message);
  }
}

// ============================================================
// MESSAGES
// ============================================================
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  switch (msg.type) {

    case 'UTIQ_DETECTED': {
      if (!tabId) { sendResponse({ ok: false }); break; }
      if (!tabState[tabId]) tabState[tabId] = { detected: false, details: [] };
      tabState[tabId].detected = true;
      const dup = tabState[tabId].details.some(
        d => d.type === msg.detail.type && d.value === msg.detail.value
      );
      if (!dup) tabState[tabId].details.push(msg.detail);
      updateBadge(tabId);
      sendResponse({ ok: true });
      break;
    }

    case 'UTIQ_CNAME_FOUND': {
      if (msg.originalDomain) blockSpecificDomain(msg.originalDomain);
      sendResponse({ ok: true });
      break;
    }

    case 'GET_STATE': {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        const t = tabs[0];
        if (!t) return sendResponse({ detected: false, details: [], blockingEnabled: false });
        const state = tabState[t.id] || { detected: false, details: [] };
        const { blockingEnabled, dohEnabled } = await chrome.storage.local.get({ blockingEnabled: false, dohEnabled: false });
        const dynRules = await chrome.declarativeNetRequest.getDynamicRules();
        sendResponse({
          ...state,
          url: t.url,
          blockingEnabled,
          dohEnabled,
          dynamicDomains: [...domainRuleMap.keys()],
          activeRuleCount: dynRules.length
        });
      });
      return true;
    }

    case 'TOGGLE_BLOCKING': {
      (async () => {
        const { blockingEnabled } = await chrome.storage.local.get({ blockingEnabled: false });
        const next = !blockingEnabled;
        await chrome.storage.local.set({ blockingEnabled: next });
        await applyAllRules(next);
        Object.keys(tabState).forEach(tid => updateBadge(parseInt(tid)));
        sendResponse({ blockingEnabled: next });
      })();
      return true;
    }

    case 'TOGGLE_DOH': {
      (async () => {
        const { dohEnabled } = await chrome.storage.local.get({ dohEnabled: false });
        const next = !dohEnabled;
        await chrome.storage.local.set({ dohEnabled: next });
        sendResponse({ dohEnabled: next });
      })();
      return true;
    }

    case 'RESCAN': {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'RESCAN' });
        sendResponse({ ok: true });
      });
      return true;
    }

    case 'DEBUG_RULES': {
      (async () => {
        const dyn = await chrome.declarativeNetRequest.getDynamicRules();
        const sets = await chrome.declarativeNetRequest.getEnabledRulesets();
        sendResponse({ dynamic: dyn, enabledSets: sets });
      })();
      return true;
    }
  }
});

// ============================================================
// NAVIGATION
// ============================================================
chrome.webNavigation.onCommitted.addListener(d => {
  if (d.frameId !== 0) return;
  tabState[d.tabId] = { detected: false, details: [] };
  updateBadge(d.tabId);
});
chrome.tabs.onRemoved.addListener(id => delete tabState[id]);

// ============================================================
// BADGE
// ============================================================
function updateBadge(tabId) {
  const s = tabState[tabId];
  if (!s) return;
  chrome.storage.local.get({ blockingEnabled: false }, ({ blockingEnabled }) => {
    if (s.detected) {
      chrome.action.setBadgeText({ text: blockingEnabled ? '✓' : '!', tabId });
      chrome.action.setBadgeBackgroundColor({ color: blockingEnabled ? '#22c55e' : '#ef4444', tabId });
    } else {
      chrome.action.setBadgeText({ text: '', tabId });
    }
  });
}
