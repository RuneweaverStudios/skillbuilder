const API_BASE = import.meta.env.VITE_API_URL || '';

const defaultFetchOpts = { credentials: 'include' };

export async function fetchSkills() {
  const res = await fetch(`${API_BASE}/api/skills`, defaultFetchOpts);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchConfig() {
  const res = await fetch(`${API_BASE}/api/config`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchPaths() {
  const res = await fetch(`${API_BASE}/api/paths`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchSkill(name) {
  const res = await fetch(`${API_BASE}/api/skills/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function createSkill(body) {
  const res = await fetch(`${API_BASE}/api/skills`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export async function updateSkill(name, body) {
  const res = await fetch(`${API_BASE}/api/skills/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export async function patchConfig(patch) {
  const res = await fetch(`${API_BASE}/api/config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export async function fetchCron() {
  const res = await fetch(`${API_BASE}/api/cron`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchWorkflows() {
  const res = await fetch(`${API_BASE}/api/workflows`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchWorkflow(name) {
  const res = await fetch(`${API_BASE}/api/workflows/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}

export async function saveWorkflow(name, content) {
  const res = await fetch(`${API_BASE}/api/workflows/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export async function deleteWorkflow(name) {
  const res = await fetch(`${API_BASE}/api/workflows/${encodeURIComponent(name)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export async function fetchAuth() {
  const res = await fetch(`${API_BASE}/api/auth`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchVisualizerActions() {
  const res = await fetch(`${API_BASE}/api/visualizer/actions`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchVisualizerWorkflows() {
  const res = await fetch(`${API_BASE}/api/visualizer/workflows`, defaultFetchOpts);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchAuthMe() {
  const res = await fetch(`${API_BASE}/api/auth/me`, defaultFetchOpts);
  if (!res.ok) return { user: null };
  return res.json();
}

export async function logout() {
  const res = await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', ...defaultFetchOpts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function publishSkill(name, target, options = {}) {
  const res = await fetch(`${API_BASE}/api/skills/${encodeURIComponent(name)}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ target, options }),
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || res.statusText);
  }
  return res.json();
}

export async function fetchChatConfig() {
  const res = await fetch(`${API_BASE}/api/chat/config`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export function getWebSocketUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = import.meta.env.DEV ? '127.0.0.1:18790' : window.location.host;
  return `${proto}//${host}`;
}
