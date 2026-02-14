import { useState, useEffect, useCallback } from 'react';
import { fetchSkills } from '../api';
import { fetchVisualizerActions, fetchVisualizerWorkflows } from '../api';
import { useLiveUpdates } from '../useLiveUpdates';

export default function Visualizer() {
  const [skills, setSkills] = useState([]);
  const [actions, setActions] = useState({});
  const [workflows, setWorkflows] = useState({ cronJobs: [], lobsterWorkflows: [] });
  const [view, setView] = useState('action');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [skillsRes, actionsRes, wfRes] = await Promise.all([
        fetchSkills(),
        fetchVisualizerActions(),
        fetchVisualizerWorkflows(),
      ]);
      setSkills(skillsRes.skills || []);
      setActions(actionsRes);
      setWorkflows(wfRes);
    } catch (_) {}
    setLoading(false);
  }, []);

  useLiveUpdates((type) => {
    if (type === 'skills' || type === 'config' || type === 'workflows') load();
  });

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <div className="p-6 text-gray-400">Loading…</div>;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex gap-2 mb-6">
        {['action', 'skills', 'workflows'].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`px-3 py-1.5 rounded text-sm capitalize ${
              view === v ? 'bg-indigo-600 text-white' : 'border border-gray-600 hover:bg-gray-700'
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      {view === 'action' && (
        <section>
          <h2 className="text-lg font-medium mb-3">Action flow (request to reply)</h2>
          <div className="p-4 rounded-lg border border-gray-700 bg-gray-800/50 font-mono text-sm overflow-x-auto">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-1 rounded bg-gray-700">Channel</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-gray-700">Gateway</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-gray-700">Dispatcher</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-indigo-800">Agent run</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-gray-700">LLM + tools</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-gray-700">Reply</span>
            </div>
            {(actions.profile || actions.allow?.length || actions.deny?.length) && (
              <div className="mt-3 pt-3 border-t border-gray-700 text-gray-400">
                Tool policy: profile={actions.profile || '(default)'}
                {actions.allow?.length ? ` allow=[${actions.allow.join(', ')}]` : ''}
                {actions.deny?.length ? ` deny=[${actions.deny.join(', ')}]` : ''}
              </div>
            )}
          </div>
        </section>
      )}

      {view === 'skills' && (
        <section>
          <h2 className="text-lg font-medium mb-3">Skills map</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {skills.map((s) => (
              <div
                key={`${s.source}-${s.name}`}
                className="p-4 rounded-lg border border-gray-700 bg-gray-800/50"
              >
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-gray-400 mt-1">{s.source}</div>
                {s.description && (
                  <p className="text-sm text-gray-400 mt-2 line-clamp-2">{s.description}</p>
                )}
              </div>
            ))}
          </div>
          {skills.length === 0 && <p className="text-gray-400 text-sm">No skills.</p>}
        </section>
      )}

      {view === 'workflows' && (
        <section className="space-y-6">
          <div>
            <h2 className="text-lg font-medium mb-3">Cron jobs</h2>
            {workflows.cronJobs?.length === 0 ? (
              <p className="text-gray-400 text-sm">No cron jobs.</p>
            ) : (
              <ul className="space-y-2">
                {workflows.cronJobs?.map((job, i) => (
                  <li key={i} className="p-3 rounded border border-gray-700 bg-gray-800/50 text-sm">
                    {job.name ?? job.id} — {job.cron ?? job.schedule ?? '?'}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h2 className="text-lg font-medium mb-3">Lobster pipelines</h2>
            {workflows.lobsterWorkflows?.length === 0 ? (
              <p className="text-gray-400 text-sm">No .lobster workflows.</p>
            ) : (
              <div className="space-y-4">
                {workflows.lobsterWorkflows?.map((wf) => (
                  <div key={wf.name} className="p-4 rounded-lg border border-gray-700 bg-gray-800/50">
                    <div className="font-medium mb-2">{wf.name}</div>
                    <div className="flex flex-wrap gap-2">
                      {wf.steps?.map((step, i) => (
                        <span
                          key={i}
                          className={`px-2 py-1 rounded text-xs ${
                            step.approval ? 'bg-amber-900/50' : 'bg-gray-700'
                          }`}
                        >
                          {step.id ?? step.command ?? 'step'}
                          {step.approval ? ' (approval)' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
