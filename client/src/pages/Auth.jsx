import { useState, useEffect } from 'react';
import { fetchAuth, fetchAuthMe, logout } from '../api';

export default function Auth() {
  const [data, setData] = useState({ models: [], channels: [] });
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadUser = () => {
    fetchAuthMe().then((r) => setUser(r.user));
  };

  useEffect(() => {
    Promise.all([fetchAuth(), fetchAuthMe()])
      .then(([authData, me]) => {
        setData(authData);
        setUser(me.user);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleLogout = () => {
    logout().then(() => setUser(null)).catch(() => setUser(null));
  };

  if (loading) return <div className="p-6 text-gray-400">Loading…</div>;

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Auth</h1>
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/30 text-red-200 text-sm">{error}</div>
      )}

      <section className="mb-8">
        <h2 className="text-lg font-medium mb-3">Manager login</h2>
        <p className="text-gray-400 text-sm mb-2">Log in with GitHub to publish skills to GitHub or ClawHub.</p>
        {user ? (
          <div className="flex items-center gap-3">
            {user.avatar && <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />}
            <span>{user.login}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-lg border border-gray-600 hover:bg-gray-700"
            >
              Log out
            </button>
          </div>
        ) : (
          <a
            href="/api/auth/github"
            className="inline-block px-4 py-2 rounded-lg border border-gray-600 hover:bg-gray-700"
          >
            Log in with GitHub
          </a>
        )}
      </section>

      <section>
        <h2 className="text-lg font-medium mb-3">OpenClaw (model & channels)</h2>
        <p className="text-gray-400 text-sm mb-3">Configure via <code className="bg-gray-800 px-1 rounded">openclaw configure</code> or docs.</p>
        {data.models?.length > 0 && (
          <ul className="space-y-2 mb-4">
            {data.models.map((m) => (
              <li key={m.id} className="p-3 rounded border border-gray-700 bg-gray-800/50 text-sm">
                {m.id}: {m.model ?? '—'} {m.configured ? '(configured)' : ''}
              </li>
            ))}
          </ul>
        )}
        {data.channels?.length > 0 && (
          <ul className="space-y-2">
            {data.channels.map((c) => (
              <li key={c.id} className="p-3 rounded border border-gray-700 bg-gray-800/50 text-sm">
                {c.id}: {c.masked ?? (c.configured ? '••••' : 'not set')}
              </li>
            ))}
          </ul>
        )}
        {(!data.models?.length && !data.channels?.length) && (
          <p className="text-gray-400 text-sm">No auth entries in config.</p>
        )}
      </section>
    </div>
  );
}
