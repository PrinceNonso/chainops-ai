const API_BASE = 'http://localhost:3000';

const $intent = document.getElementById('intent');
const $analyzeBtn = document.getElementById('analyzeBtn');
const $deployBtn = document.getElementById('deployBtn');
const $blueprint = document.getElementById('analysisCard');const $statusPanel = document.getElementById('statusPanel');
const $deploymentStatus = document.getElementById('deploymentStatus');
const $logs = document.getElementById('logs');
const $metrics = document.getElementById('metrics');

let currentBlueprint = null;
let currentDeploymentId = null;
let pollInterval = null;
let currentTxData = null; // <-- store parsed token transaction

$analyzeBtn.addEventListener('click', async () => {
  const intentText = $intent.value.trim();
  if (!intentText) return alert('Please type an intent.');

  // Reset UI
  $analyzeBtn.disabled = true;
  $blueprint.classList.add('hidden');
  $statusPanel.classList.add('hidden');
  $deployBtn.disabled = true;
  $blueprint.innerHTML = 'Thinking...';
  currentTxData = null;
  currentBlueprint = null;

  // --- 1. Check if intent is a token send ---
  const txMatch = intentText.match(/send\s*\$?(\d+(?:\.\d+)?)\s*(\w+)\s*to\s*(0x[a-fA-F0-9]{40})/i);
  if (txMatch) {
    const amountUSD = parseFloat(txMatch[1]);
    const token = txMatch[2].toUpperCase();
    const recipient = txMatch[3];
    const estimatedFeeETH = 0.00021; // fixed demo fee
    const tokenAmount = amountUSD; // assuming 1 token = $1 for demo

    currentTxData = { token, tokenAmount, recipient, estimatedFeeETH };

    $blueprint.classList.remove('hidden');
    $blueprint.innerHTML = `
      <h3>Transaction Preview</h3>
      <div><strong>Action:</strong> Send ${tokenAmount} ${token} to ${recipient}</div>
      <div><strong>Estimated Fee:</strong> ${estimatedFeeETH} ETH</div>
    `;

    $deployBtn.disabled = false;
    $analyzeBtn.disabled = false;
    return; // stop here for transaction case
  }

  // --- 2. Otherwise, call backend for normal "blueprint" deployment ---
  try {
    const res = await fetch(`${API_BASE}/intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent: intentText })
    });
    const bp = await res.json();
    currentBlueprint = bp;
    renderBlueprint(bp);
    $deployBtn.disabled = false;
  } catch (err) {
    console.error(err);
    alert('Failed to analyze intent. Make sure backend is running at http://localhost:3000');
  } finally {
    $analyzeBtn.disabled = false;
  }
});

$deployBtn.addEventListener('click', async () => {
  // --- 1. If this is a token transaction demo ---
  if (currentTxData) {
    const fakeTxHash = "0x" + [...Array(64)]
      .map(() => Math.floor(Math.random() * 16).toString(16))
      .join("");

    $blueprint.innerHTML += `
      <br><strong>Transaction Sent!</strong><br>
      Fake TX Hash: <code>${fakeTxHash}</code>
    `;

    $deployBtn.disabled = true;
    $analyzeBtn.disabled = false;
    return;
  }

  // --- 2. Normal backend deployment ---
  if (!currentBlueprint) return alert('No blueprint to deploy.');
  $deployBtn.disabled = true;
  $analyzeBtn.disabled = true;
  $statusPanel.classList.remove('hidden');
  $logs.textContent = '';
  $deploymentStatus.textContent = 'Starting...';
  $metrics.textContent = '';

  try {
    const res = await fetch(`${API_BASE}/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blueprintId: currentBlueprint.id })
    });
    const data = await res.json();
    currentDeploymentId = data.deploymentId;
    startPollingDeployment(currentDeploymentId);
  } catch (err) {
    console.error(err);
    alert('Deploy failed. Check backend.');
    $deployBtn.disabled = false;
    $analyzeBtn.disabled = false;
  }
});

function renderBlueprint(bp) {
  $blueprint.classList.remove('hidden');
  $blueprint.innerHTML = `
    <h3>Blueprint</h3>
    <div><strong>Intent:</strong> ${escapeHtml(bp.intent)}</div>
    <div><strong>Provider:</strong> ${escapeHtml(bp.provider)}</div>
    <div><strong>Cost:</strong> ${escapeHtml(bp.costEstimate)}</div>
    <div style="margin-top:6px"><strong>Specs:</strong>
      <ul>
        <li>CPU: ${escapeHtml(bp.specs.cpu)}</li>
        <li>Memory: ${escapeHtml(bp.specs.memory)}</li>
        <li>Storage: ${escapeHtml(bp.specs.storage)}</li>
        <li>Region: ${escapeHtml(bp.specs.region)}</li>
      </ul>
    </div>
  `;
}

function escapeHtml(s = '') {
  return s.replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
}

async function pollOnce(deploymentId) {
  try {
    const [depRes, metricsRes] = await Promise.all([
      fetch(`${API_BASE}/deploy/${deploymentId}`),
      fetch(`${API_BASE}/deploy/${deploymentId}/metrics`)
    ]);
    const dep = await depRes.json();
    const metrics = await metricsRes.json();

    $deploymentStatus.textContent = `Status: ${dep.status}`;
    $logs.textContent = dep.logs.join('\n');
    $metrics.innerHTML = `
      <div><strong>Uptime:</strong> ${metrics.uptimePct.toFixed(1)}%</div>
      <div><strong>Latency:</strong> ${metrics.latencyMs} ms</div>
      <div><strong>Requests served:</strong> ${metrics.requestsServed}</div>
    `;

    if (dep.status === 'running' && metrics.uptimePct >= 80) {
      clearInterval(pollInterval);
      pollInterval = null;
      $analyzeBtn.disabled = false;
      $deployBtn.disabled = false;
    }
  } catch (err) {
    console.error('poll error', err);
  }
}

function startPollingDeployment(deploymentId) {
  if (pollInterval) clearInterval(pollInterval);
  pollOnce(deploymentId);
  pollInterval = setInterval(() => pollOnce(deploymentId), 1000);
}

window.addEventListener('unload', () => {
  if (pollInterval) clearInterval(pollInterval);
});
