const fs = require('fs');
const path = require('path');
const JSON5 = require('json5');

const { getPaths } = require('./paths');

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;
const YAML_NAME = /^name:\s*["']?([^"'\r\n]+)["']?\s*$/m;
const YAML_DESC = /^description:\s*["']?([^"']*)["']?\s*$/m;

/**
 * Parse SKILL.md frontmatter and body.
 * @param {string} content - Full file content
 * @returns {{ name?: string, description?: string, body: string, rawFrontmatter?: string }}
 */
function parseSkillMd(content) {
  const match = String(content).match(FRONTMATTER_REGEX);
  if (!match) return { body: String(content) };
  const [, frontmatter, body] = match;
  const name = frontmatter.match(YAML_NAME)?.[1]?.trim();
  const description = frontmatter.match(YAML_DESC)?.[1]?.trim();
  return { name, description, body: body || '', rawFrontmatter: frontmatter };
}

/**
 * Read a single skill dir: SKILL.md frontmatter + name from dir.
 * @param {string} skillDir - Absolute path to skill directory
 * @param {string} source - 'workspace' | 'managed' | 'bundled'
 * @returns {{ name: string, description?: string, source: string, path: string } | null}
 */
function readSkillEntry(skillDir, source) {
  const skillName = path.basename(skillDir);
  const skillMdPath = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) return null;
  try {
    const content = fs.readFileSync(skillMdPath, 'utf8');
    const parsed = parseSkillMd(content);
    const name = parsed.name || skillName;
    return {
      name,
      description: parsed.description,
      source,
      path: skillDir,
    };
  } catch (_) {
    return null;
  }
}

/**
 * List all skill directories under a root (non-recursive).
 * @param {string} rootDir
 * @returns {string[]} absolute paths to skill dirs
 */
function listSkillDirs(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  const dirs = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const skillPath = path.join(rootDir, e.name);
    const hasSkillMd = fs.existsSync(path.join(skillPath, 'SKILL.md'));
    if (hasSkillMd) dirs.push(skillPath);
  }
  return dirs;
}

/**
 * Load openclaw.json and return skills.entries (enabled/disabled, etc.)
 * @param {string} configPath
 * @returns {Record<string, { enabled?: boolean, env?: object, apiKey?: string }>}
 */
function getSkillsConfig(configPath) {
  if (!fs.existsSync(configPath)) return {};
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const config = JSON5.parse(raw);
    return config?.skills?.entries ?? {};
  } catch (_) {
    return {};
  }
}

/**
 * List all skills from workspace, managed, and optionally extraDirs.
 * @param {object} [opts] - { openclawHome }
 * @returns {{ skills: Array<{ name: string, description?: string, source: string, path: string, enabled?: boolean }> }}
 */
function listSkills(opts = {}) {
  const paths = getPaths(opts);
  const entriesConfig = getSkillsConfig(paths.configPath);
  const skills = [];
  const seen = new Set();

  // Workspace (highest precedence)
  for (const skillDir of listSkillDirs(paths.workspaceSkills)) {
    const entry = readSkillEntry(skillDir, 'workspace');
    if (entry && !seen.has(entry.name)) {
      seen.add(entry.name);
      const cfg = entriesConfig[entry.name];
      skills.push({ ...entry, enabled: cfg?.enabled !== false });
    }
  }

  // Managed
  for (const skillDir of listSkillDirs(paths.managedSkills)) {
    const entry = readSkillEntry(skillDir, 'managed');
    if (entry && !seen.has(entry.name)) {
      seen.add(entry.name);
      const cfg = entriesConfig[entry.name];
      skills.push({ ...entry, enabled: cfg?.enabled !== false });
    }
  }

  // extraDirs from config (lowest)
  try {
    const raw = fs.readFileSync(paths.configPath, 'utf8');
    const config = JSON5.parse(raw);
    const extraDirs = config?.skills?.load?.extraDirs ?? [];
    for (const dir of extraDirs) {
      const resolved = path.resolve(dir.replace(/^~/, require('os').homedir()));
      for (const skillDir of listSkillDirs(resolved)) {
        const entry = readSkillEntry(skillDir, 'extra');
        if (entry && !seen.has(entry.name)) {
          seen.add(entry.name);
          const cfg = entriesConfig[entry.name];
          skills.push({ ...entry, enabled: cfg?.enabled !== false });
        }
      }
    }
  } catch (_) {}

  return { skills };
}

const SKILL_NAME_REGEX = /^[a-z0-9-]+$/;
function validateSkillName(name) {
  if (typeof name !== 'string' || name.length === 0 || name.length > 64) return false;
  return SKILL_NAME_REGEX.test(name);
}

/**
 * Find skill directory by name (workspace first, then managed).
 * @returns {string | null} absolute path or null
 */
function findSkillDir(name, opts = {}) {
  const paths = getPaths(opts);
  const ws = path.join(paths.workspaceSkills, name);
  const managed = path.join(paths.managedSkills, name);
  if (fs.existsSync(path.join(ws, 'SKILL.md'))) return ws;
  if (fs.existsSync(path.join(managed, 'SKILL.md'))) return managed;
  return null;
}

/**
 * Get full skill content for editor (name, description, body, optional file lists).
 */
function getSkillContent(name, opts = {}) {
  const dir = findSkillDir(name, opts);
  if (!dir) return null;
  const skillMdPath = path.join(dir, 'SKILL.md');
  const content = fs.readFileSync(skillMdPath, 'utf8');
  const parsed = parseSkillMd(content);
  const scriptsDir = path.join(dir, 'scripts');
  const refsDir = path.join(dir, 'references');
  const assetsDir = path.join(dir, 'assets');
  const listFiles = (d) => (fs.existsSync(d) ? fs.readdirSync(d) : []);
  return {
    name: parsed.name || path.basename(dir),
    description: parsed.description,
    body: parsed.body,
    rawFrontmatter: parsed.rawFrontmatter,
    path: dir,
    files: {
      scripts: listFiles(scriptsDir),
      references: listFiles(refsDir),
      assets: listFiles(assetsDir),
    },
  };
}

/**
 * Build SKILL.md content from name, description, body, optional rawFrontmatter.
 */
function buildSkillMd(name, description, body, rawFrontmatter) {
  const front = rawFrontmatter && rawFrontmatter.trim()
    ? rawFrontmatter.trim()
    : `name: ${name}\ndescription: ${description || ''}\n`;
  return `---\n${front}\n---\n\n${body || ''}`;
}

/**
 * Create a new skill in workspace/skills/<name>.
 */
function createSkill(name, { description = '', body = '' }, opts = {}) {
  if (!validateSkillName(name)) throw new Error('Invalid skill name: use lowercase letters, digits, and hyphens only (max 64 chars).');
  const paths = getPaths(opts);
  fs.mkdirSync(paths.workspaceSkills, { recursive: true });
  const skillDir = path.join(paths.workspaceSkills, name);
  if (fs.existsSync(skillDir)) throw new Error(`Skill already exists: ${name}`);
  fs.mkdirSync(skillDir, { recursive: true });
  const md = buildSkillMd(name, description, body, null);
  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), md, 'utf8');
  return { name, path: skillDir };
}

/**
 * Update an existing skill's SKILL.md.
 */
function updateSkill(name, { description, body, rawFrontmatter }, opts = {}) {
  const dir = findSkillDir(name, opts);
  if (!dir) throw new Error(`Skill not found: ${name}`);
  const skillMdPath = path.join(dir, 'SKILL.md');
  const existing = fs.readFileSync(skillMdPath, 'utf8');
  const parsed = parseSkillMd(existing);
  const newDesc = description !== undefined ? description : parsed.description;
  const newBody = body !== undefined ? body : parsed.body;
  const newFront = rawFrontmatter !== undefined ? rawFrontmatter : parsed.rawFrontmatter;
  const finalName = parsed.name || path.basename(dir);
  const md = buildSkillMd(finalName, newDesc, newBody, newFront);
  fs.writeFileSync(skillMdPath, md, 'utf8');
  return { name: finalName, path: dir };
}

module.exports = {
  parseSkillMd,
  readSkillEntry,
  listSkillDirs,
  getSkillsConfig,
  listSkills,
  validateSkillName,
  findSkillDir,
  getSkillContent,
  buildSkillMd,
  createSkill,
  updateSkill,
};
