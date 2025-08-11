// server.js
const express = require('express');
const cors = require('cors');
const { randomUUID } = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

const blueprints = {};   // blueprintId -> blueprint
const deployments = {};  // deploymentId -> deployment + intervalRef

function makeCostEstimate() {
  return (Math.random() * 45 + 5).toFixed(2);
}

app.post('/intent', (req, res) => {
  const { intent } = req.body;
  if (!intent || intent.trim().length === 0) {
    return res.status(400).json({ error: 'Missing intent text' });
  }

  const id = randomUUID();
  const providers = ['Polygon RPC', 'Akash', 'AWS (t3.small)', 'GCP (e2-medium)'];
  const provider = providers[Math.floor(Math.random() * providers.length)];

  const blueprint = {
    id,
    intent,
    provider,
    costEstimate: `$${makeCostEstimate()}/month`,
    specs: {
      nodes: 1,
      cpu: '2 vCPU',
      memory: '4 GB',
      storage: '50 GB SSD',
      region: 'eu-central-1'
    },
    createdAt: new Date().toISOString()
  };

  blueprints[id] = blueprint;

  // simulate AI thinking latency minimally
  setTimeout(() => res.json(blueprint), 250);
});

app.post('/deploy', (req, res) => {
  const { blueprintId } = req.body;
  if (!blueprintId || !blueprints[blueprintId]) {
    return res.status(400).json({ error: 'Invalid blueprintId' });
  }

  const deploymentId = randomUUID();
  const blueprint = blueprints[blueprintId];

  const deployment = {
    id: deploymentId,
    blueprintId,
    provider: blueprint.provider,
    status: 'initializing',
    logs: [`[${new Date().toISOString()}] Deployment created for blueprint ${blueprintId}`],
    metrics: {
      uptimePct: 0,
      latencyMs: 999,
      requestsServed: 0
    },
    createdAt: new Date().toISOString()
  };

  deployments[deploymentId] = deployment;

  // Simulate worker progress with interval updates
  let ticks = 0;
  const iv = setInterval(() => {
    ticks += 1;
    const ts = new Date().toISOString();

    if (ticks === 1) deployment.logs.push(`[${ts}] Provisioning virtual machines...`);
    if (ticks === 3) deployment.logs.push(`[${ts}] Installing node software and dependencies...`);
    if (ticks === 5) deployment.logs.push(`[${ts}] Syncing chain data (bootstrap)...`);
    if (ticks === 7) deployment.logs.push(`[${ts}] Finalizing configuration and health checks...`);
    if (ticks === 8) {
      deployment.status = 'running';
      deployment.logs.push(`[${ts}] Node is now running and accepting requests.`);
    }

    // Metrics evolve over time
    if (deployment.status === 'running') {
      deployment.metrics.uptimePct = Math.min(100, deployment.metrics.uptimePct + Math.random() * 6 + 2);
      deployment.metrics.latencyMs = Math.max(30, Math.round(30 + Math.random() * 120));
      deployment.metrics.requestsServed += Math.floor(Math.random() * 120);
    } else {
      deployment.metrics.uptimePct = Math.max(0, deployment.metrics.uptimePct + Math.random() * 3);
      deployment.metrics.latencyMs = Math.round(200 + Math.random() * 400);
    }

    // Keep logs bounded
    if (deployment.logs.length > 200) deployment.logs.shift();

    // stop sim after a while to avoid runaway intervals (demo)
    if (ticks > 40) {
      clearInterval(iv);
    }
  }, 1000);

  // store intervalRef so we could clear it later if needed
  deployment._interval = iv;
  deployments[deploymentId] = deployment;

  res.json({ deploymentId, status: deployment.status });
});

app.get('/deploy/:id', (req, res) => {
  const id = req.params.id;
  const dep = deployments[id];
  if (!dep) return res.status(404).json({ error: 'Deployment not found' });
  // don't send _interval in payload
  const { _interval, ...safe } = dep;
  res.json(safe);
});

app.get('/deploy/:id/metrics', (req, res) => {
  const id = req.params.id;
  const dep = deployments[id];
  if (!dep) return res.status(404).json({ error: 'Deployment not found' });
  res.json(dep.metrics);
});

app.get('/blueprint/:id', (req, res) => {
  const id = req.params.id;
  const bp = blueprints[id];
  if (!bp) return res.status(404).json({ error: 'Blueprint not found' });
  res.json(bp);
});

app.get('/', (req, res) => {
  res.send('ChainOps backend is running.');
});

app.listen(PORT, () => {
  console.log(`Mock ChainOps backend running on http://localhost:${PORT}`);
});
