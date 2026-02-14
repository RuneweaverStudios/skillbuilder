import { useState, useEffect, useCallback } from 'react';
import { fetchConfig, patchConfig } from '../api';
import { useLiveUpdates } from '../useLiveUpdates';

const PROFILES = ['full', 'messaging', 'coding', 'minimal'];

export default function Tools() {
  const [config, setConfig] = useState({ tools: {}, agents: {} });
  const [profile, setProfile] = useState('');
  const [allow, setAllow] = useState('');
  const [deny, setDeny] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchConfig();
      setConfig(data);
      setProfile(data.tools?.profile ?? '');
      setAllow(Array.isArray(data.tools?.allow) ? data.tools.allow.join(', ') : '');
      setDeny(Array.isArray(data.tools?.deny) ? data.tools.deny.join(', ') : '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useLiveUpdates((type) => {
    if (type === 'config') load();
  });

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      const patch = {
        tools: {
          ...(profile && { profile }),
          allow: allow ? allow.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
          deny: deny ? deny.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
        },
      };
      await patchConfig(patch);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-6 text-gray-400">Loading…</div>;

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Tools</h1>
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/30 text-red-200 text-sm">{error}</div>
      )}
      <div className="space-y-4">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Profile</label>
          <select
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
            className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white"
          >
            <option value="">(none)</option>
            {PROFILES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-1">Allow (comma-separated, e.g. group:fs, browser)</label>
          <input
            type="text"
            value={allow}
            onChange={(e) => setAllow(e.target.value)}
            className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-400 mb-1">Deny (comma-separated)</label>
          <input
            type="text"
            value={deny}
            onChange={(e) => setDeny(e.target.value)}
            className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white"
          />
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}
