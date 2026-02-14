const fs = require('fs');
const path = require('path');
const JSON5 = require('json5');
const { getPaths } = require('./paths');

/**
 * Read openclaw.json and return full config or a section.
 * @param {object} [opts] - { openclawHome, section: 'tools' | undefined }
 * @returns {object}
 */
function getConfig(opts = {}) {
  const paths = getPaths(opts);
  if (!fs.existsSync(paths.configPath)) return {};
  try {
    const raw = fs.readFileSync(paths.configPath, 'utf8');
    const config = JSON5.parse(raw);
    const section = opts.section;
    if (section === 'tools') {
      return {
        tools: config?.tools ?? {},
        agents: config?.agents ?? {},
      };
    }
    return config;
  } catch (_) {
    return {};
  }
}

/**
 * Merge patch into config and write openclaw.json. Creates file if missing.
 */
function patchConfig(patch, opts = {}) {
  const paths = getPaths(opts);
  let config = {};
  if (fs.existsSync(paths.configPath)) {
    try {
      const raw = fs.readFileSync(paths.configPath, 'utf8');
      config = JSON5.parse(raw);
    } catch (_) {}
  }
  deepMerge(config, patch);
  fs.mkdirSync(path.dirname(paths.configPath), { recursive: true });
  fs.writeFileSync(paths.configPath, JSON.stringify(config, null, 2), 'utf8');
}

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] != null && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
}

module.exports = { getConfig, patchConfig };
