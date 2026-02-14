const fs = require('fs');
const path = require('path');
const os = require('os');
const JSON5 = require('json5');

const DEFAULT_OPENCLAW_HOME = path.join(os.homedir(), '.openclaw');
const DEFAULT_WORKSPACE = path.join(DEFAULT_OPENCLAW_HOME, 'workspace');

/**
 * Resolve OPENCLAW_HOME (default ~/.openclaw).
 * @param {string} [envHome] - Optional override from process.env.OPENCLAW_HOME
 * @returns {string}
 */
function getOpenClawHome(envHome = process.env.OPENCLAW_HOME) {
  return path.resolve(envHome || DEFAULT_OPENCLAW_HOME);
}

/**
 * Read openclaw.json and return agents.defaults.workspace or default path.
 * @param {string} openclawHome
 * @returns {string} workspace root path
 */
function getWorkspaceDir(openclawHome) {
  const configPath = path.join(openclawHome, 'openclaw.json');
  if (!fs.existsSync(configPath)) return path.join(openclawHome, 'workspace');
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const config = JSON5.parse(raw);
    const workspace = config?.agents?.defaults?.workspace;
    if (workspace) return path.resolve(workspace);
  } catch (_) {}
  return path.join(openclawHome, 'workspace');
}

/**
 * Get paths used by the manager.
 * @param {object} [opts] - { openclawHome }
 * @returns {{ openclawHome: string, workspace: string, configPath: string, workspaceSkills: string, managedSkills: string }}
 */
function getPaths(opts = {}) {
  const openclawHome = opts.openclawHome ?? getOpenClawHome();
  const workspace = getWorkspaceDir(openclawHome);
  return {
    openclawHome,
    workspace,
    configPath: path.join(openclawHome, 'openclaw.json'),
    workspaceSkills: path.join(workspace, 'skills'),
    managedSkills: path.join(openclawHome, 'skills'),
    workflowDir: path.join(workspace, 'workflows'),
    cronJobsPath: path.join(openclawHome, 'cron', 'jobs.json'),
  };
}

module.exports = {
  getOpenClawHome,
  getWorkspaceDir,
  getPaths,
  DEFAULT_OPENCLAW_HOME,
  DEFAULT_WORKSPACE,
};
