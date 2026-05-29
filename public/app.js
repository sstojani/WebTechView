const state = {
  stats: null,
  tokens: [],
  activeView: 'dashboard'
};

const elements = {
  adminKey: document.querySelector('#admin-key'),
  scanKey: document.querySelector('#scan-key'),
  viewTitle: document.querySelector('#view-title'),
  toast: document.querySelector('#toast')
};

document.querySelectorAll('.nav-item').forEach((button) => {
  button.addEventListener('click', () => showView(button.dataset.view));
});

document.querySelector('#refresh').addEventListener('click', refreshAll);
document.querySelector('#scan-form').addEventListener('submit', runScan);
document.querySelector('#token-form').addEventListener('submit', createToken);
document.querySelector('#token-filter').addEventListener('input', renderTokens);
document.querySelector('#tokens-list').addEventListener('click', handleTokenAction);
elements.adminKey.addEventListener('input', () => {
  elements.scanKey.value = elements.adminKey.value;
});

refreshAll();

function showView(view) {
  state.activeView = view;
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('active', section.id === `${view}-view`);
  });

  const titles = {
    dashboard: 'Command Dashboard',
    search: 'Technology Search',
    tokens: 'Token Management'
  };
  elements.viewTitle.textContent = titles[view];
}

async function refreshAll() {
  try {
    const stats = await api('/api/stats');
    state.stats = stats;
    state.tokens = stats.tokens;
    renderDashboard(stats);
    renderTokens();
  } catch (error) {
    showToast(error.message);
  }
}

async function runScan(event) {
  event.preventDefault();
  const url = document.querySelector('#scan-url').value.trim();
  const status = document.querySelector('#scan-status');
  status.textContent = 'Scanning target...';

  try {
    const scan = await api(`/api/scan?url=${encodeURIComponent(url)}`, {
      key: elements.scanKey.value.trim()
    });
    status.textContent = `${scan.technologies.length} technologies detected`;
    renderScanResults(scan);
    await refreshAll();
  } catch (error) {
    status.textContent = error.message;
  }
}

async function createToken(event) {
  event.preventDefault();
  const tokenBox = document.querySelector('#token-created');
  tokenBox.classList.add('hidden');

  try {
    const created = await api('/api/tokens', {
      method: 'POST',
      body: {
        name: document.querySelector('#token-name').value.trim(),
        rateLimitMax: Number(document.querySelector('#token-limit').value),
        rateLimitWindowSeconds: Number(document.querySelector('#token-window').value)
      }
    });

    await api('/api/technologies', { key: created.token });
    tokenBox.innerHTML = `<strong>Token created and tested.</strong><span class="muted">Copy it now. It will not be shown again.</span><code>${escapeHtml(created.token)}</code>`;
    tokenBox.classList.remove('hidden');
    showToast('Token created and validated.');
    await refreshAll();
  } catch (error) {
    showToast(error.message);
  }
}

async function handleTokenAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const token = state.tokens.find((item) => item.id === button.dataset.id);
  if (!token) return;

  if (button.dataset.action === 'delete') {
    if (!confirm(`Remove token "${token.name}"?`)) return;
    await api(`/api/tokens/${encodeURIComponent(token.id)}`, { method: 'DELETE' });
    showToast('Token removed.');
    await refreshAll();
    return;
  }

  const limit = prompt('Requests allowed per window:', token.rateLimitMax || 60);
  if (!limit) return;
  const windowSeconds = prompt('Window length in seconds:', token.rateLimitWindowSeconds || 60);
  if (!windowSeconds) return;

  await api(`/api/tokens/${encodeURIComponent(token.id)}`, {
    method: 'PATCH',
    body: {
      rateLimitMax: Number(limit),
      rateLimitWindowSeconds: Number(windowSeconds)
    }
  });
  showToast('Token limit updated.');
  await refreshAll();
}

function renderDashboard(stats) {
  const usage = stats.usage;
  const tokens = stats.tokens;
  document.querySelector('#total-requests').textContent = formatNumber(usage.totalRequests);
  document.querySelector('#total-scans').textContent = formatNumber(usage.totalScans);
  document.querySelector('#token-count').textContent = formatNumber(tokens.length);
  document.querySelector('#last-request').textContent = usage.lastRequestAt ? relativeTime(usage.lastRequestAt) : 'Never';

  const max = Math.max(usage.totalRequests, usage.totalScans, tokens.length, 1);
  setMeter('#requests-meter', usage.totalRequests, max);
  setMeter('#scans-meter', usage.totalScans, max);
  setMeter('#tokens-meter', tokens.length, max);

  renderUsageChart(usage.daily);
  renderRecentScans(stats.recentScans);
}

function renderUsageChart(daily) {
  const chart = document.querySelector('#usage-chart');
  const days = lastSevenDays();
  const max = Math.max(...days.map((day) => daily[day]?.requests ?? 0), 1);

  chart.innerHTML = days.map((day) => {
    const count = daily[day]?.requests ?? 0;
    const height = Math.max(4, Math.round((count / max) * 100));
    return `<div class="bar"><span style="height:${height}%"></span><small>${day.slice(5)}</small></div>`;
  }).join('');
}

function renderRecentScans(scans) {
  const list = document.querySelector('#recent-scans');
  if (!scans.length) {
    list.innerHTML = '<div class="event"><strong>No scans yet</strong><span class="muted">Run a search to populate events.</span></div>';
    return;
  }

  list.innerHTML = scans.map((scan) => `
    <div class="event">
      <strong>${escapeHtml(scan.url)}</strong>
      <span class="muted">${scan.technologyCount} technologies · ${relativeTime(scan.scannedAt)}</span>
    </div>
  `).join('');
}

function renderScanResults(scan) {
  const results = document.querySelector('#scan-results');
  document.querySelector('#raw-json').textContent = JSON.stringify(scan, null, 2);

  if (!scan.technologies.length) {
    results.innerHTML = '<section class="panel"><h2>No technologies detected</h2></section>';
    return;
  }

  results.innerHTML = scan.technologies.map((technology) => `
    <article class="tech-card">
      <strong>${escapeHtml(technology.name)}</strong>
      <span class="muted">${escapeHtml(technology.category || 'Unknown')}</span>
      <div class="token-meta">
        <span class="pill">Version: ${escapeHtml(technology.version || 'unknown')}</span>
        <span class="pill">Evidence: ${escapeHtml((technology.evidence || []).join(', ') || 'unknown')}</span>
      </div>
      <span class="confidence">${escapeHtml(String(technology.confidence))}% confidence</span>
    </article>
  `).join('');
}

function renderTokens() {
  const filter = document.querySelector('#token-filter').value.trim().toLowerCase();
  const list = document.querySelector('#tokens-list');
  const tokens = state.tokens.filter((token) =>
    !filter || token.name.toLowerCase().includes(filter) || token.tokenPreview.toLowerCase().includes(filter)
  );

  if (!tokens.length) {
    list.innerHTML = '<div class="token-card"><div><strong>No tokens found</strong><span class="muted">Create a token from the right panel.</span></div></div>';
    return;
  }

  list.innerHTML = tokens.map((token) => `
    <article class="token-card">
      <div>
        <strong>${escapeHtml(token.name)}</strong>
        <span class="muted">${escapeHtml(token.tokenPreview)}</span>
        <div class="token-meta">
          <span class="pill">${formatNumber(token.usage?.requests || 0)} requests</span>
          <span class="pill">${formatNumber(token.usage?.scans || 0)} scans</span>
          <span class="pill">${escapeHtml(token.rateLimitMax || 'Default')} requests / ${escapeHtml(token.rateLimitWindowSeconds || 'default')} sec</span>
          <span class="pill">Last used: ${token.lastUsedAt ? relativeTime(token.lastUsedAt) : 'Never'}</span>
        </div>
      </div>
      <div class="token-actions">
        <button class="small-button" data-action="limit" data-id="${escapeHtml(token.id)}">Change Limit</button>
        <button class="small-button danger-button" data-action="delete" data-id="${escapeHtml(token.id)}">Remove</button>
      </div>
    </article>
  `).join('');
}

async function api(path, options = {}) {
  const headers = {
    'X-API-Key': options.key ?? elements.adminKey.value.trim()
  };

  if (options.body) headers['Content-Type'] = 'application/json';

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

function setMeter(selector, value, max) {
  document.querySelector(selector).style.width = `${Math.max(8, Math.round((value / max) * 100))}%`;
}

function lastSevenDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return date.toISOString().slice(0, 10);
  });
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value);
}

function relativeTime(value) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  setTimeout(() => elements.toast.classList.remove('show'), 3600);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
