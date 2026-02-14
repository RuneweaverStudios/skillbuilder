import { useState, useEffect, useCallback } from 'react';
import { fetchCron, fetchWorkflows, fetchWorkflow, saveWorkflow, deleteWorkflow } from '../api';

export default function Workflows() {
  const [cronJobs, setCronJobs] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [workflowContent, setWorkflowContent] = useState('');
  const [newWorkflowName, setNewWorkflowName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cronRes, wfRes] = await Promise.all([fetchCron(), fetchWorkflows()]);
      setCronJobs(cronRes.jobs || []);
      setWorkflows(wfRes.workflows || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!editing) return;
    fetchWorkflow(editing)
      .then(setWorkflowContent)
      .catch(() => setWorkflowContent(''));
  }, [editing]);

  const handleSaveWorkflow = async () => {
    if (!editing) return;
    setError(null);
    try {
      await saveWorkflow(editing, workflowContent);
      setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateWorkflow = async () => {
    const name = newWorkflowName.trim().replace(/[^a-zA-Z0-9-_]/g, '');
    if (!name) return;
    setError(null);
    try {
      await saveWorkflow(name, 'name: ' + name + '\nsteps: []\n');
      setNewWorkflowName('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteWorkflow = async (name) => {
    if (!confirm(`Delete workflow "${name}"?`)) return;
    setError(null);
    try {
      await deleteWorkflow(name);
      if (editing === name) setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="p-6 text-gray-400">Loading…</div>;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Workflows</h1>
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/30 text-red-200 text-sm">{error}</div>
      )}

      <section className="mb-8">
        <h2 className="text-lg font-medium mb-3">Cron jobs</h2>
        {cronJobs.length === 0 ? (
          <p className="text-gray-400 text-sm">No cron jobs. Start Gateway to manage via RPC.</p>
        ) : (
          <ul className="space-y-2">
            {cronJobs.map((job, i) => (
              <li key={i} className="p-3 rounded border border-gray-700 bg-gray-800/50 text-sm">
                {job.name ?? job.id} — {job.cron ?? job.schedule ?? '?'}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-medium mb-3">Lobster workflows</h2>
        {!editing ? (
          <>
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={newWorkflowName}
                onChange={(e) => setNewWorkflowName(e.target.value)}
                placeholder="New workflow name"
                className="px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white flex-1"
              />
              <button
                type="button"
                onClick={handleCreateWorkflow}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
              >
                Add
              </button>
            </div>
            {workflows.length === 0 ? (
              <p className="text-gray-400 text-sm">No .lobster files in workspace/workflows.</p>
            ) : (
              <ul className="space-y-2">
                {workflows.map((name) => (
                  <li key={name} className="flex items-center justify-between p-3 rounded border border-gray-700 bg-gray-800/50">
                    <span>{name}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(name)}
                        className="px-2 py-1 text-sm rounded border border-gray-600 hover:bg-gray-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWorkflow(name)}
                        className="px-2 py-1 text-sm rounded border border-red-700 text-red-300 hover:bg-red-900/30"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium">{editing}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3 py-1 text-sm rounded border border-gray-600 hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveWorkflow}
                  className="px-3 py-1 text-sm rounded bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Save
                </button>
              </div>
            </div>
            <textarea
              value={workflowContent}
              onChange={(e) => setWorkflowContent(e.target.value)}
              rows={16}
              className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white font-mono text-sm"
            />
          </div>
        )}
      </section>
    </div>
  );
}
