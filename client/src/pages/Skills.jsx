import { useState, useEffect, useCallback } from 'react';
import { fetchSkills, fetchAuthMe, publishSkill } from '../api';
import { useLiveUpdates } from '../useLiveUpdates';
import SkillBuilder from './SkillBuilder';

export default function Skills({ createSkillFromContent, clearCreateSkillFromContent }) {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [builderSkill, setBuilderSkill] = useState(null);
  const [builderInitialContent, setBuilderInitialContent] = useState(null);
  const [user, setUser] = useState(null);
  const [publishTarget, setPublishTarget] = useState(null);
  const [publishOpts, setPublishOpts] = useState({});
  const [publishLoading, setPublishLoading] = useState(false);

  useEffect(() => {
    fetchAuthMe().then((r) => setUser(r.user));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSkills();
      setSkills(data.skills || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useLiveUpdates((type) => {
    if (type === 'skills') load();
  });

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (createSkillFromContent && builderSkill === null) {
      setBuilderInitialContent(createSkillFromContent);
      clearCreateSkillFromContent?.();
      setBuilderSkill('');
    }
  }, [createSkillFromContent, clearCreateSkillFromContent, builderSkill]);

  if (builderSkill !== null) {
    return (
      <SkillBuilder
        skillName={builderSkill === '' ? undefined : builderSkill}
        onClose={() => { setBuilderSkill(null); setBuilderInitialContent(null); }}
        onSaved={() => load()}
        initialDescription={builderInitialContent?.description ?? ''}
        initialBody={builderInitialContent?.body ?? ''}
      />
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Skills</h1>
        <button
          type="button"
          onClick={() => setBuilderSkill('')}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          New skill
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/30 text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-gray-400">Loading skills…</div>
      ) : skills.length === 0 ? (
        <div className="text-gray-400">No skills found. Add skills to your workspace or install from ClawHub.</div>
      ) : (
        <ul className="space-y-3">
          {skills.map((s) => (
            <li
              key={`${s.source}-${s.name}`}
              className="p-4 rounded-lg border border-gray-700 bg-gray-800/50 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <span className="font-medium">{s.name}</span>
                <span className="ml-2 text-xs text-gray-400">({s.source})</span>
                {s.enabled === false && (
                  <span className="ml-2 text-xs text-amber-400">disabled</span>
                )}
                {s.description && (
                  <p className="text-sm text-gray-400 mt-1">{s.description}</p>
                )}
              </div>
              <div className="flex gap-2 flex-wrap">
                {(s.source === 'workspace' || s.source === 'managed') && (
                  <button
                    type="button"
                    onClick={() => setBuilderSkill(s.name)}
                    className="px-3 py-1 text-sm rounded border border-gray-600 hover:bg-gray-700"
                  >
                    Edit
                  </button>
                )}
                {user && (s.source === 'workspace' || s.source === 'managed') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPublishTarget({ name: s.name, target: 'github' })}
                      className="px-3 py-1 text-sm rounded border border-gray-600 hover:bg-gray-700"
                    >
                      Publish to GitHub
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishTarget({ name: s.name, target: 'clawhub' })}
                      className="px-3 py-1 text-sm rounded border border-gray-600 hover:bg-gray-700"
                    >
                      Publish to ClawHub
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {publishTarget && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-10 p-4">
          <div className="bg-gray-800 rounded-lg p-6 max-w-md w-full border border-gray-700">
            <h3 className="font-medium mb-3">
              Publish to {publishTarget.target === 'github' ? 'GitHub' : 'ClawHub'}
            </h3>
            {publishTarget.target === 'github' && (
              <div className="space-y-2 mb-4">
                <input
                  type="text"
                  placeholder="Repo name"
                  value={publishOpts.repoName ?? publishTarget.name}
                  onChange={(e) => setPublishOpts((o) => ({ ...o, repoName: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-700"
                />
                <select
                  value={publishOpts.visibility ?? 'public'}
                  onChange={(e) => setPublishOpts((o) => ({ ...o, visibility: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-700"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
            )}
            {publishTarget.target === 'clawhub' && (
              <div className="space-y-2 mb-4">
                <input
                  type="text"
                  placeholder="Slug"
                  value={publishOpts.slug ?? publishTarget.name}
                  onChange={(e) => setPublishOpts((o) => ({ ...o, slug: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-700"
                />
                <input
                  type="text"
                  placeholder="Version (e.g. 1.0.0)"
                  value={publishOpts.version ?? ''}
                  onChange={(e) => setPublishOpts((o) => ({ ...o, version: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-700"
                />
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => { setPublishTarget(null); setPublishOpts({}); }}
                className="px-3 py-1 rounded border border-gray-600 hover:bg-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishLoading}
                onClick={async () => {
                  setPublishLoading(true);
                  try {
                    await publishSkill(publishTarget.name, publishTarget.target, publishOpts);
                    setPublishTarget(null);
                    setPublishOpts({});
                  } catch (err) {
                    setError(err.message);
                  } finally {
                    setPublishLoading(false);
                  }
                }}
                className="px-3 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {publishLoading ? 'Publishing…' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
