import { useState, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { fetchSkill, createSkill, updateSkill } from '../api';

const NAME_REGEX = /^[a-z0-9-]*$/;

const SKILL_TEMPLATES = [
  {
    id: 'cli-helper',
    label: 'CLI helper',
    description: 'Helps users run and understand terminal commands for a specific tool or workflow.',
    body: `# When to use

Use this skill when the user wants to run CLI commands, debug shell usage, or understand options for a specific tool.

# Instructions

1. Identify the tool or command the user needs.
2. Prefer safe, read-only commands when exploring (e.g. \`--help\`, \`--version\`).
3. For destructive or system-changing commands, confirm with the user first.
4. Show the exact command and briefly explain what it does.`,
  },
  {
    id: 'api-integration',
    label: 'API integration',
    description: 'Guides the agent to call external APIs and handle responses correctly.',
    body: `# When to use

Use this skill when the user needs to call an external API, integrate with a service, or handle API keys and errors.

# Instructions

1. Determine the API base URL and required headers (e.g. Authorization).
2. Prefer environment variables or user-provided config for secrets; never hardcode keys.
3. Handle rate limits, timeouts, and non-2xx responses; surface clear errors to the user.
4. Document required env vars or config in the skill metadata.`,
  },
  {
    id: 'documentation',
    label: 'Documentation',
    description: 'Helps write, structure, and maintain docs and READMEs.',
    body: `# When to use

Use this skill when the user wants to create or update documentation, README files, or inline comments.

# Instructions

1. Match the existing style and structure of the project (e.g. README sections, doc format).
2. Include prerequisites, setup steps, and usage examples where relevant.
3. Keep prose clear and scannable; use lists and headings.
4. For code examples, use the correct language and ensure they are runnable when possible.`,
  },
];

export default function SkillBuilder({ skillName, onClose, onSaved, initialDescription = '', initialBody = '' }) {
  const isNew = !skillName;
  const [name, setName] = useState('');
  const [description, setDescription] = useState(initialDescription);
  const [body, setBody] = useState(initialBody);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const nameValid = name.length > 0 && name.length <= 64 && NAME_REGEX.test(name);

  useEffect(() => {
    if (!isNew && skillName) {
      setLoading(true);
      setError(null);
      fetchSkill(skillName)
        .then((data) => {
          setName(data.name || '');
          setDescription(data.description || '');
          setBody(data.body || '');
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else if (isNew && (initialBody || initialDescription)) {
      setDescription(initialDescription);
      setBody(initialBody);
    }
  }, [isNew, skillName, initialBody, initialDescription]);

  const applyTemplate = useCallback((t) => {
    setDescription(t.description);
    setBody(t.body);
  }, []);

  const handleSave = useCallback(async () => {
    setError(null);
    if (isNew && !nameValid) {
      setError('Name must be lowercase letters, digits, and hyphens only (1–64 chars).');
      return;
    }
    if (!description.trim()) {
      setError('Description is required.');
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        await createSkill({ name: name.trim(), description: description.trim(), body });
        onSaved?.();
        onClose?.();
      } else {
        await updateSkill(skillName, { description: description.trim(), body });
        onSaved?.();
        onClose?.();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }, [isNew, name, description, body, skillName, nameValid, onSaved, onClose]);

  if (loading) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="text-gray-400">Loading skill…</div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">{isNew ? 'New skill' : `Edit: ${skillName}`}</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-600 hover:bg-gray-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || (isNew && !nameValid)}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/30 text-red-200 text-sm">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {isNew && (
          <section>
            <h2 className="text-lg font-medium mb-2">Start from template</h2>
            <p className="text-sm text-gray-400 mb-2">Optional: prefill description and instructions.</p>
            <div className="flex flex-wrap gap-2">
              {SKILL_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t)}
                  className="px-3 py-2 rounded-lg border border-gray-600 hover:bg-gray-700 text-sm"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </section>
        )}
        <section>
          <h2 className="text-lg font-medium mb-2">Basics</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-gray-400 mb-1">Name (slug)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                onBlur={() => setNameTouched(true)}
                disabled={!isNew}
                placeholder="my-skill"
                className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white disabled:opacity-70"
              />
              {nameTouched && isNew && !nameValid && name.length > 0 && (
                <p className="text-amber-400 text-xs mt-1">Use only lowercase letters, digits, and hyphens (max 64).</p>
              )}
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Description (one sentence; used for triggering)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this skill does and when to use it"
                className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white"
              />
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-medium">Instructions</h2>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="text-sm text-indigo-400 hover:text-indigo-300"
            >
              {showPreview ? 'Edit' : 'Preview'}
            </button>
          </div>
          <p className="text-sm text-gray-400 mb-2">Markdown body — what the agent reads after choosing this skill.</p>
          {showPreview ? (
            <div className="min-h-[200px] p-4 rounded border border-gray-600 bg-gray-800 text-gray-200 text-sm [&_h1]:text-lg [&_h2]:text-base [&_ul]:list-disc [&_ul]:pl-5 [&_pre]:bg-gray-900 [&_pre]:p-2 [&_pre]:rounded">
              <ReactMarkdown>{body || '*No content yet.*'}</ReactMarkdown>
            </div>
          ) : (
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="# When to use\n\nUse this skill when..."
              rows={14}
              className="w-full px-3 py-2 rounded border border-gray-600 bg-gray-800 text-white font-mono text-sm"
            />
          )}
        </section>
      </div>
    </div>
  );
}
