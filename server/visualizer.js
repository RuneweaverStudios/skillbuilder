const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const JSON5 = require('json5');
const { getPaths } = require('./paths');
const { getConfig } = require('./config');

function getActionsSummary() {
  const config = getConfig({ section: 'tools' });
  const tools = config.tools || {};
  return {
    profile: tools.profile,
    allow: tools.allow,
    deny: tools.deny,
  };
}

function getWorkflowsForVisualizer() {
  const paths = getPaths();
  const cronJobs = [];
  if (fs.existsSync(paths.cronJobsPath)) {
    try {
      const raw = fs.readFileSync(paths.cronJobsPath, 'utf8');
      const data = JSON5.parse(raw);
      cronJobs.push(...(data.jobs || []));
    } catch (_) {}
  }
  const lobsterWorkflows = [];
  if (fs.existsSync(paths.workflowDir)) {
    const files = fs.readdirSync(paths.workflowDir).filter((f) => f.endsWith('.lobster'));
    for (const f of files) {
      const name = f.slice(0, -8);
      const filePath = path.join(paths.workflowDir, f);
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = yaml.load(raw);
        const steps = parsed?.steps || [];
        lobsterWorkflows.push({
          name,
          steps: steps.map((s) => ({
            id: s.id,
            command: s.command,
            approval: s.approval,
            condition: s.condition || s.when,
          })),
        });
      } catch (_) {
        lobsterWorkflows.push({ name, steps: [] });
      }
    }
  }
  return { cronJobs, lobsterWorkflows };
}

module.exports = { getActionsSummary, getWorkflowsForVisualizer };
