const http = require('http');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const path = require('path');
const { WebSocketServer } = require('ws');
const { getPaths } = require('./paths');
const { listSkills, getSkillContent, createSkill, updateSkill } = require('./skills');
const { getConfig, patchConfig } = require('./config');
const { createWatcher } = require('./watcher');
const { getActionsSummary, getWorkflowsForVisualizer } = require('./visualizer');
const { getSessionFromCookie, setSession, deleteSession, getSessionCookie, clearSessionCookie } = require('./auth');
const { findSkillDir } = require('./skills');

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID;
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET;
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:18790';
const REDIRECT_AFTER_AUTH = process.env.REDIRECT_AFTER_AUTH || '/';
const MANAGER_TOKEN = process.env.MANAGER_TOKEN;

const VALID_TOOL_PROFILES = new Set(['full', 'messaging', 'coding', 'minimal']);

const app = express();
const PORT = process.env.PORT || 18790;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

if (MANAGER_TOKEN) {
  app.use('/api', (req, res, next) => {
    if (req.path === '/auth/github' || req.path === '/auth/callback') return next();
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.query?.token;
    if (token !== MANAGER_TOKEN) {
      return res.status(401).json({ error: 'Unauthorized (set MANAGER_TOKEN or provide Bearer token)' });
    }
    next();
  });
}

const paths = getPaths();

// GET /api/skills
app.get('/api/skills', (req, res) => {
  try {
    const { skills } = listSkills();
    res.json({ skills });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to list skills' });
  }
});

// GET /api/config
app.get('/api/config', (req, res) => {
  try {
    const config = getConfig({ section: 'tools' });
    res.json(config);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to read config' });
  }
});

// GET /api/paths
app.get('/api/paths', (req, res) => {
  res.json({
    openclawHome: paths.openclawHome,
    workspace: paths.workspace,
    workspaceSkills: paths.workspaceSkills,
  });
});

// GET /api/skills/:name - full content for editor
app.get('/api/skills/:name', (req, res) => {
  try {
    const content = getSkillContent(req.params.name);
    if (!content) return res.status(404).json({ error: 'Skill not found' });
    res.json(content);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to read skill' });
  }
});

// POST /api/skills - create skill
app.post('/api/skills', (req, res) => {
  try {
    const { name, description, body } = req.body || {};
    if (!name) return res.status(400).json({ error: 'name is required' });
    const result = createSkill(name, { description: description || '', body: body || '' });
    res.status(201).json(result);
  } catch (err) {
    console.error(err);
    if (err.message.includes('Invalid skill name')) return res.status(400).json({ error: err.message });
    if (err.message.includes('already exists')) return res.status(409).json({ error: err.message });
    res.status(500).json({ error: err.message || 'Failed to create skill' });
  }
});

// PUT /api/skills/:name - update skill
app.put('/api/skills/:name', (req, res) => {
  try {
    const { description, body, rawFrontmatter } = req.body || {};
    const result = updateSkill(req.params.name, { description, body, rawFrontmatter });
    res.json(result);
  } catch (err) {
    console.error(err);
    if (err.message.includes('not found')) return res.status(404).json({ error: err.message });
    res.status(500).json({ error: err.message || 'Failed to update skill' });
  }
});

// PATCH /api/config - merge tools/agents patch into openclaw.json
app.patch('/api/config', (req, res) => {
  try {
    const patch = req.body || {};
    if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'Empty patch' });
    if (patch.tools?.profile != null && !VALID_TOOL_PROFILES.has(patch.tools.profile)) {
      return res.status(400).json({ error: `tools.profile must be one of: ${[...VALID_TOOL_PROFILES].join(', ')}` });
    }
    patchConfig(patch);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to update config' });
  }
});

// GET /api/cron - list cron jobs (from file; Gateway RPC not implemented)
app.get('/api/cron', (req, res) => {
  try {
    if (!fs.existsSync(paths.cronJobsPath)) return res.json({ jobs: [] });
    const raw = fs.readFileSync(paths.cronJobsPath, 'utf8');
    const data = require('json5').parse(raw);
    res.json({ jobs: data.jobs || [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to read cron' });
  }
});

// GET /api/workflows - list Lobster .lobster files
app.get('/api/workflows', (req, res) => {
  try {
    const dir = paths.workflowDir;
    if (!fs.existsSync(dir)) return res.json({ workflows: [] });
    const names = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.lobster'))
      .map((f) => f.slice(0, -8));
    res.json({ workflows: names });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to list workflows' });
  }
});

// GET /api/workflows/:name
app.get('/api/workflows/:name', (req, res) => {
  try {
    const name = req.params.name.replace(/[^a-zA-Z0-9-_]/g, '');
    const filePath = path.join(paths.workflowDir, `${name}.lobster`);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Workflow not found' });
    const content = fs.readFileSync(filePath, 'utf8');
    res.type('text/yaml').send(content);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to read workflow' });
  }
});

// PUT /api/workflows/:name
app.put('/api/workflows/:name', (req, res) => {
  try {
    const name = req.params.name.replace(/[^a-zA-Z0-9-_]/g, '');
    if (!name) return res.status(400).json({ error: 'Invalid name' });
    const content = typeof req.body === 'string' ? req.body : (req.body?.content ?? '');
    if (content.trim()) {
      try {
        require('js-yaml').load(content);
      } catch (yamlErr) {
        return res.status(400).json({ error: `Invalid YAML: ${yamlErr.message}` });
      }
    }
    fs.mkdirSync(paths.workflowDir, { recursive: true });
    const filePath = path.join(paths.workflowDir, `${name}.lobster`);
    fs.writeFileSync(filePath, content, 'utf8');
    res.json({ ok: true, name });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to write workflow' });
  }
});

// DELETE /api/workflows/:name
app.delete('/api/workflows/:name', (req, res) => {
  try {
    const name = req.params.name.replace(/[^a-zA-Z0-9-_]/g, '');
    const filePath = path.join(paths.workflowDir, `${name}.lobster`);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Workflow not found' });
    fs.unlinkSync(filePath);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to delete workflow' });
  }
});

// GET /api/visualizer/actions
app.get('/api/visualizer/actions', (req, res) => {
  try {
    res.json(getActionsSummary());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to get actions' });
  }
});

// GET /api/visualizer/workflows
app.get('/api/visualizer/workflows', (req, res) => {
  try {
    res.json(getWorkflowsForVisualizer());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to get workflows' });
  }
});

// GET /api/auth/me - current manager user (GitHub login)
app.get('/api/auth/me', (req, res) => {
  const session = getSessionFromCookie(req.headers.cookie);
  if (!session || !session.login) return res.status(401).json({ user: null });
  res.json({ user: { login: session.login, avatar: session.avatar } });
});

// GET /api/auth/github - redirect to GitHub OAuth
app.get('/api/auth/github', (req, res) => {
  if (!GITHUB_CLIENT_ID) return res.status(503).json({ error: 'GitHub OAuth not configured (GITHUB_CLIENT_ID)' });
  const state = require('crypto').randomBytes(16).toString('hex');
  const redirectUri = `${BASE_URL}/api/auth/callback`;
  const url = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=repo&state=${state}`;
  res.redirect(url);
});

// GET /api/auth/callback - GitHub OAuth callback
app.get('/api/auth/callback', (req, res) => {
  const { code, state } = req.query;
  if (!code || !GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
    return res.redirect('/?auth=error');
  }
  const redirectUri = `${BASE_URL}/api/auth/callback`;
  fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, client_secret: GITHUB_CLIENT_SECRET, code, redirect_uri: redirectUri }),
  })
    .then((r) => r.json())
    .then((data) => {
      if (data.error) throw new Error(data.error);
      return fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      }).then((r) => r.json()).then((user) => ({ user, token: data.access_token }));
    })
    .then(({ user, token }) => {
      const sessionId = setSession({ login: user.login, avatar: user.avatar_url, githubToken: token });
      res.setHeader('Set-Cookie', getSessionCookie(sessionId));
      res.redirect(REDIRECT_AFTER_AUTH);
    })
    .catch(() => res.redirect('/?auth=error'));
});

// POST /api/auth/logout
app.post('/api/auth/logout', (req, res) => {
  const match = req.headers.cookie?.match(/openclaw_mgr_session=([^;]+)/);
  if (match) deleteSession(match[1].trim());
  res.setHeader('Set-Cookie', clearSessionCookie());
  res.json({ ok: true });
});

// POST /api/skills/:name/publish - requires auth, target: github | clawhub
app.post('/api/skills/:name/publish', (req, res) => {
  const session = getSessionFromCookie(req.headers.cookie);
  if (!session?.login) return res.status(401).json({ error: 'Log in with GitHub first' });
  const { target, options = {} } = req.body || {};
  if (!target || !['github', 'clawhub'].includes(target)) return res.status(400).json({ error: 'target must be github or clawhub' });
  const skillDir = findSkillDir(req.params.name);
  if (!skillDir) return res.status(404).json({ error: 'Skill not found' });
  if (target === 'github') {
    const repoName = (options.repoName || req.params.name).replace(/[^a-zA-Z0-9-_]/g, '');
    if (!repoName) return res.status(400).json({ error: 'Invalid repo name' });
    const token = session.githubToken;
    if (!token) return res.status(401).json({ error: 'GitHub token missing; log in again' });
    const owner = session.login;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const files = [];
    const skillMdPath = path.join(skillDir, 'SKILL.md');
    if (fs.existsSync(skillMdPath)) files.push({ path: 'SKILL.md', content: fs.readFileSync(skillMdPath, 'utf8') });
    for (const sub of ['scripts', 'references', 'assets']) {
      const subDir = path.join(skillDir, sub);
      if (!fs.existsSync(subDir)) continue;
      const entries = fs.readdirSync(subDir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isFile()) {
          const fpath = path.join(subDir, e.name);
          files.push({ path: `${sub}/${e.name}`, content: fs.readFileSync(fpath, 'utf8') });
        }
      }
    }
    fetch('https://api.github.com/user/repos', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: repoName, private: options.visibility === 'private' }),
    })
      .then((r) => (r.ok ? r.json() : r.json().then((j) => { throw new Error(j.message || 'Create repo failed'); })))
      .then((repo) => {
        const putFile = (idx) => {
          if (idx >= files.length) return res.json({ ok: true, url: repo.html_url });
          const file = files[idx];
          return fetch(`https://api.github.com/repos/${owner}/${repoName}/contents/${file.path}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ message: `Add ${file.path}`, content: Buffer.from(file.content).toString('base64') }),
          })
            .then((r) => (r.ok ? putFile(idx + 1) : r.json().then((j) => { throw new Error(j.message || 'Push failed'); })));
        };
        return putFile(0);
      })
      .catch((err) => res.status(500).json({ error: err.message }));
    return;
  }
  if (target === 'clawhub') {
    const { execSync } = require('child_process');
    try {
      execSync(`clawhub publish "${skillDir}" ${options.slug ? `--slug ${options.slug}` : ''} ${options.version ? `--version ${options.version}` : ''}`, { stdio: 'inherit', env: process.env });
      return res.json({ ok: true, message: 'Published to ClawHub' });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'clawhub publish failed' });
    }
  }
});

// GET /api/auth - list OpenClaw auth (masked)
app.get('/api/auth', (req, res) => {
  try {
    const config = getConfig();
    const models = [];
    const agentsConfig = config?.agents?.defaults ?? config?.agents?.list;
    if (config?.agent?.model) models.push({ id: 'default', model: config.agent.model, configured: true });
    if (agentsConfig?.model) models.push({ id: 'default', model: agentsConfig.model, configured: true });
    const channels = [];
    const ch = config?.channels ?? {};
    for (const [key] of Object.entries(ch)) {
      channels.push({ id: key, configured: true, masked: '••••' });
    }
    res.json({ models, channels });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to read auth' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// GET /api/chat/config — Gateway WebSocket URL and auth for OpenClaw chat
app.get('/api/chat/config', (req, res) => {
  try {
    const config = getConfig();
    const gw = config.gateway || {};
    const port = typeof gw.port === 'number' ? gw.port : 18789;
    let gatewayWsUrl;
    if (gw.mode === 'remote' && typeof gw.remote?.url === 'string' && gw.remote.url.trim()) {
      const u = gw.remote.url.trim();
      gatewayWsUrl = u.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
      if (!/^wss?:\/\//i.test(gatewayWsUrl)) gatewayWsUrl = `wss://${gatewayWsUrl}`;
    } else {
      gatewayWsUrl = `ws://127.0.0.1:${port}`;
    }
    const token = process.env.OPENCLAW_GATEWAY_TOKEN?.trim() || (typeof gw.auth?.token === 'string' ? gw.auth.token.trim() : null) || null;
    res.json({ gatewayWsUrl, gatewayToken: token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'Failed to get chat config' });
  }
});

// Serve static client in production
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (require('fs').existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const server = http.createServer(app);

// WebSocket: broadcast to all clients
const wss = new WebSocketServer({ server });
function broadcast(message) {
  const data = typeof message === 'string' ? message : JSON.stringify(message);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(data);
  });
}

// Watcher: on change, broadcast { type: 'skills' } or { type: 'config' }
const closeWatcher = createWatcher((type) => {
  broadcast(JSON.stringify({ type }));
});

server.on('close', () => closeWatcher());

server.listen(PORT, '127.0.0.1', () => {
  console.log(`OpenClaw Manager server at http://127.0.0.1:${PORT}`);
});
