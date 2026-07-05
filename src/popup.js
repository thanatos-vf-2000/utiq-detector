// ============================================================
// UTIQ DETECTOR - Popup Script
// ============================================================

const TYPE_LABELS = {
  network_fetch:      'FETCH',
  network_xhr:        'XHR',
  network_beacon:     'BEACON',
  dom_script:         'SCRIPT',
  dom_script_inline:  'INLINE JS',
  dom_iframe:         'IFRAME',
  dom_link:           'LINK',
  dom_pixel:          'PIXEL',
  cname:              'CNAME',
  cname_chain:        'CNAME CHAIN'
};

const $ = id => document.getElementById(id);

const statusCard     = $('statusCard');
const statusIcon     = $('statusIcon');
const statusLabel    = $('statusLabel');
const statusSub      = $('statusSub');
const siteUrl        = $('siteUrl');
const blockToggle    = $('blockToggle');
const blockStatus    = $('blockStatus');
const blockWarning   = $('blockWarning');
const dohToggle      = $('dohToggle');
const dohStatus      = $('dohStatus');
const detailsSection = $('detailsSection');
const detailsToggle  = $('detailsToggle');
const detailsList    = $('detailsList');
const detailsCount   = $('detailsCount');
const dynamicSection = $('dynamicSection');
const dynamicList    = $('dynamicList');
const rescanBtn      = $('rescanBtn');
const refreshBtn     = $('refreshBtn');
const footerInfo     = $('footerInfo');
const indicator      = $('indicator');

// ============================================================
// CHARGEMENT DE L'ÉTAT
// ============================================================
function loadState() {
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (state) => {
    if (!state) { renderNoData(); return; }
    renderState(state);
  });
}

function renderState(state) {
  const { detected, blockingEnabled, dohEnabled = false, details = [], url, dynamicDomains = [] } = state;

  // URL du site
  if (url) {
    try {
      const u = new URL(url);
      siteUrl.textContent = u.hostname + (u.pathname !== '/' ? u.pathname.slice(0, 30) : '');
    } catch {
      siteUrl.textContent = url.slice(0, 50);
    }
  }

  // Status card
  if (detected && !blockingEnabled) {
    setStatus('detected', '⚠', 'Utiq detected !', `${details.length} signal(s) found`);
  } else if (detected && blockingEnabled) {
    setStatus('blocked', '🛡', 'Utiq blocked', `${details.length} intercepted signal(s)`);
  } else {
    setStatus('clean', '✅', 'No trace of Utiq', 'This site does not appear to use Utiq');
  }

  // Toggle blocage
  blockToggle.checked = blockingEnabled;
  updateBlockUI(blockingEnabled);

  // Toggle recherche DNS Cloudflare
  dohToggle.checked = dohEnabled;
  updateDohUI(dohEnabled);

  // Détails des détections
  if (details.length > 0) {
    detailsSection.style.display = 'block';
    detailsCount.textContent = details.length;
    renderDetails(details, blockingEnabled);
  } else {
    detailsSection.style.display = 'none';
  }

  // Domaines bloqués dynamiquement (CNAME)
  if (dynamicDomains.length > 0) {
    dynamicSection.style.display = 'block';
    dynamicList.innerHTML = '';
    dynamicDomains.forEach(d => {
      const el = document.createElement('div');
      el.className = 'dynamic-item';
      el.innerHTML = `<span class="detail-type type-cname">CNAME BLOCKED</span><span class="detail-value">${d}</span>`;
      dynamicList.appendChild(el);
    });
  } else {
    dynamicSection.style.display = 'none';
  }

  const now = new Date().toLocaleTimeString('fr-FR');
  footerInfo.textContent = `Scan : ${now}`;
  indicator.className = 'indicator ' + (detected ? (blockingEnabled ? 'active' : 'danger') : '');
}

function setStatus(type, icon, label, sub) {
  statusCard.className = `status-card ${type}`;
  statusIcon.className = `status-icon ${type}`;
  statusIcon.textContent = icon;
  statusLabel.className = `status-label ${type}`;
  statusLabel.textContent = label;
  statusSub.textContent = sub;
}

function renderNoData() {
  siteUrl.textContent = 'Page cannot be parsed';
  setStatus('clean', '-', 'No data', 'Go to a website to analyze it');
}

function renderDetails(details, blockingEnabled) {
  detailsList.innerHTML = '';
  details.forEach(d => {
    const item = document.createElement('div');
    item.className = 'detail-item';

    const typeSpan = document.createElement('span');
    typeSpan.className = `detail-type type-${d.type}`;
    typeSpan.textContent = TYPE_LABELS[d.type] || d.type.toUpperCase();

    const valSpan = document.createElement('span');
    valSpan.className = 'detail-value';
    let text = d.chain || d.value || '';
    if (d.snippet) text = d.snippet.slice(0, 80) + '…';
    if (text.length > 72) text = text.slice(0, 69) + '…';
    valSpan.textContent = text;

    // Icône bloqué si blocage actif
    if (blockingEnabled) {
      const badge = document.createElement('span');
      badge.className = 'blocked-badge';
      badge.textContent = '🚫';
      item.appendChild(typeSpan);
      item.appendChild(valSpan);
      item.appendChild(badge);
    } else {
      item.appendChild(typeSpan);
      item.appendChild(valSpan);
    }

    detailsList.appendChild(item);
  });
}

function updateBlockUI(enabled) {
  blockStatus.textContent = enabled
    ? 'Active - Blocked Utiq requests'
    : 'Inactive - requests are being processed';
  blockWarning.classList.toggle('visible', enabled);
}

function updateDohUI(enabled) {
  dohStatus.textContent = enabled
    ? 'Active - CNAME resolved via cloudflare-dns.com'
    : 'Inactive - no external DNS lookup';
}

// ============================================================
// ÉVÉNEMENTS
// ============================================================
blockToggle.addEventListener('change', () => {
  chrome.runtime.sendMessage({ type: 'TOGGLE_BLOCKING' }, (resp) => {
    if (resp) {
      updateBlockUI(resp.blockingEnabled);
      setTimeout(loadState, 300);
    }
  });
});

dohToggle.addEventListener('change', () => {
  chrome.runtime.sendMessage({ type: 'TOGGLE_DOH' }, (resp) => {
    if (resp) updateDohUI(resp.dohEnabled);
  });
});

detailsToggle.addEventListener('click', () => {
  const open = detailsList.classList.toggle('open');
  detailsToggle.classList.toggle('open', open);
});

rescanBtn.addEventListener('click', () => {
  rescanBtn.textContent = '⏳ Scan...';
  rescanBtn.disabled = true;
  chrome.runtime.sendMessage({ type: 'RESCAN' }, () => {
    setTimeout(() => {
      loadState();
      rescanBtn.textContent = '🔄 Rescan';
      rescanBtn.disabled = false;
    }, 2500);
  });
});

refreshBtn.addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) chrome.tabs.reload(tabs[0].id);
    window.close();
  });
});

// Poll toutes les 2s
const poll = setInterval(loadState, 2000);
window.addEventListener('unload', () => clearInterval(poll));

loadState();

// ============================================================
// DEBUG : affiche les règles actives dans la console du popup
// ============================================================
chrome.runtime.sendMessage({ type: 'DEBUG_RULES' }, (resp) => {
  if (!resp) return;
  console.log('[Utiq Debug] Enabled rulesets:', resp.enabledSets);
  console.log('[Utiq Debug] Dynamic rules:', resp.dynamic.length, resp.dynamic.map(r =>
    `#${r.id} prio=${r.priority} ${r.condition.regexFilter || r.condition.urlFilter}`
  ));
});
