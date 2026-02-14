const chokidar = require('chokidar');
const { getPaths } = require('./paths');

const DEBOUNCE_MS = 400;

/**
 * Create a file watcher and call onEvent(type) when skills or config change.
 * @param {(type: 'skills' | 'config') => void} onEvent
 * @returns {() => void} cleanup function
 */
function createWatcher(onEvent) {
  const paths = getPaths();
  const watched = [];
  let skillsTimer = null;
  let configTimer = null;

  function emitSkills() {
    if (skillsTimer) clearTimeout(skillsTimer);
    skillsTimer = setTimeout(() => {
      skillsTimer = null;
      onEvent('skills');
    }, DEBOUNCE_MS);
  }

  function emitConfig() {
    if (configTimer) clearTimeout(configTimer);
    configTimer = setTimeout(() => {
      configTimer = null;
      onEvent('config');
    }, DEBOUNCE_MS);
  }

  if (require('fs').existsSync(paths.workspaceSkills)) {
    const w1 = chokidar.watch(paths.workspaceSkills, { ignoreInitial: true });
    w1.on('add', emitSkills).on('unlink', emitSkills).on('change', emitSkills).on('addDir', emitSkills).on('unlinkDir', emitSkills);
    watched.push(w1);
  }

  if (require('fs').existsSync(paths.managedSkills)) {
    const w2 = chokidar.watch(paths.managedSkills, { ignoreInitial: true });
    w2.on('add', emitSkills).on('unlink', emitSkills).on('change', emitSkills).on('addDir', emitSkills).on('unlinkDir', emitSkills);
    watched.push(w2);
  }

  if (require('fs').existsSync(paths.configPath)) {
    const w3 = chokidar.watch(paths.configPath, { ignoreInitial: true });
    w3.on('change', emitConfig);
    watched.push(w3);
  }

  const workflowDir = paths.workflowDir;
  if (require('fs').existsSync(workflowDir)) {
    const w4 = chokidar.watch(workflowDir, { ignoreInitial: true });
    w4.on('add', emitWorkflows).on('unlink', emitWorkflows).on('change', emitWorkflows);
    watched.push(w4);
  }
  let workflowsTimer = null;
  function emitWorkflows() {
    if (workflowsTimer) clearTimeout(workflowsTimer);
    workflowsTimer = setTimeout(() => {
      workflowsTimer = null;
      onEvent('workflows');
    }, DEBOUNCE_MS);
  }

  return function close() {
    watched.forEach((w) => w.close());
    if (skillsTimer) clearTimeout(skillsTimer);
    if (configTimer) clearTimeout(configTimer);
    if (workflowsTimer) clearTimeout(workflowsTimer);
  };
}

module.exports = { createWatcher };
