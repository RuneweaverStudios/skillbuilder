#!/usr/bin/env node
const { program } = require('commander');
const { getPaths } = require('../server/paths');
const { listSkills } = require('../server/skills');
const { getConfig, patchConfig } = require('../server/config');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

program.name('openclaw-mgr').description('OpenClaw Manager CLI').version('0.1.0');

function getPathsOpts() {
  return getPaths({ openclawHome: process.env.OPENCLAW_HOME });
}

function jsonOut(obj, opts) {
  if (opts.json) console.log(JSON.stringify(obj, null, 2));
}

// --- Skills ---
const skillsCmd = program.command('skills').description('Manage skills');

skillsCmd
  .command('list')
  .description('List all skills')
  .option('--json', 'Output JSON')
  .action((opts) => {
    const { skills } = listSkills();
    if (opts.json) console.log(JSON.stringify({ skills }, null, 2));
    else {
      if (skills.length === 0) console.log('No skills found.');
      else skills.forEach((s) => console.log(`${s.name} (${s.source}) ${s.enabled === false ? '[disabled]' : ''}`));
    }
  });

skillsCmd
  .command('install <slug>')
  .description('Install a skill from ClawHub (runs clawhub install)')
  .option('--json', 'Output JSON')
  .action((slug, opts) => {
    const paths = getPathsOpts();
    const workdir = paths.workspace;
    const skillsDir = path.join(workdir, 'skills');
    if (!fs.existsSync(skillsDir)) fs.mkdirSync(skillsDir, { recursive: true });
    try {
      execSync(`clawhub install ${slug}`, {
        stdio: 'inherit',
        cwd: workdir,
        env: { ...process.env, CLAWHUB_WORKDIR: workdir },
      });
      jsonOut({ ok: true, slug }, opts);
    } catch (err) {
      if (opts.json) console.log(JSON.stringify({ ok: false, error: err.message }));
      else throw err;
    }
  });

skillsCmd
  .command('enable <name>')
  .description('Enable a skill')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const config = getConfig();
    const entries = config?.skills?.entries ?? {};
    entries[name] = { ...entries[name], enabled: true };
    patchConfig({ skills: { entries } });
    jsonOut({ ok: true, name, enabled: true }, opts);
    if (!opts.json) console.log(`Enabled: ${name}`);
  });

skillsCmd
  .command('disable <name>')
  .description('Disable a skill')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const config = getConfig();
    const entries = config?.skills?.entries ?? {};
    entries[name] = { ...entries[name], enabled: false };
    patchConfig({ skills: { entries } });
    jsonOut({ ok: true, name, enabled: false }, opts);
    if (!opts.json) console.log(`Disabled: ${name}`);
  });

skillsCmd
  .command('remove <name>')
  .description('Remove a skill (delete folder from workspace or managed)')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const paths = getPathsOpts();
    const workspaceSkill = path.join(paths.workspaceSkills, name);
    const managedSkill = path.join(paths.managedSkills, name);
    let removed = false;
    if (fs.existsSync(workspaceSkill)) {
      fs.rmSync(workspaceSkill, { recursive: true });
      removed = true;
    }
    if (fs.existsSync(managedSkill)) {
      fs.rmSync(managedSkill, { recursive: true });
      removed = true;
    }
    if (!removed) {
      if (opts.json) console.log(JSON.stringify({ ok: false, error: `Skill not found: ${name}` }));
      else throw new Error(`Skill not found: ${name}`);
    } else {
      jsonOut({ ok: true, name }, opts);
      if (!opts.json) console.log(`Removed skill: ${name}`);
    }
  });

// --- Tools ---
const toolsCmd = program.command('tools').description('Manage tool policy');

toolsCmd
  .command('profile [name]')
  .description('Get or set tools profile (full|messaging|coding|minimal)')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const config = getConfig({ section: 'tools' });
    if (!name) {
      jsonOut({ profile: config.tools?.profile ?? null }, opts);
      if (!opts.json) console.log(config.tools?.profile ?? '(none)');
      return;
    }
    patchConfig({ tools: { profile: name } });
    jsonOut({ ok: true, profile: name }, opts);
    if (!opts.json) console.log(`Set profile: ${name}`);
  });

toolsCmd
  .command('allow [tools...]')
  .description('Set tools.allow (comma-separated or space-separated)')
  .option('--json', 'Output JSON')
  .action((tools, opts) => {
    const list = tools && tools.length ? tools.flatMap((t) => t.split(',')).map((s) => s.trim()).filter(Boolean) : [];
    patchConfig({ tools: { allow: list } });
    jsonOut({ ok: true, allow: list }, opts);
    if (!opts.json) console.log('Allow:', list.length ? list.join(', ') : '(clear)');
  });

toolsCmd
  .command('deny [tools...]')
  .description('Set tools.deny')
  .option('--json', 'Output JSON')
  .action((tools, opts) => {
    const list = tools && tools.length ? tools.flatMap((t) => t.split(',')).map((s) => s.trim()).filter(Boolean) : [];
    patchConfig({ tools: { deny: list } });
    jsonOut({ ok: true, deny: list }, opts);
    if (!opts.json) console.log('Deny:', list.length ? list.join(', ') : '(clear)');
  });

// --- Workflows ---
const workflowsCmd = program.command('workflows').description('Manage Lobster workflows');

workflowsCmd
  .command('list')
  .description('List .lobster workflow files')
  .option('--json', 'Output JSON')
  .action((opts) => {
    const paths = getPathsOpts();
    const dir = paths.workflowDir;
    if (!fs.existsSync(dir)) {
      jsonOut({ workflows: [] }, opts);
      if (!opts.json) console.log('No workflows.');
      return;
    }
    const names = fs.readdirSync(dir).filter((f) => f.endsWith('.lobster')).map((f) => f.slice(0, -8));
    jsonOut({ workflows: names }, opts);
    if (!opts.json) names.forEach((n) => console.log(n));
  });

workflowsCmd
  .command('add <name>')
  .description('Create a new workflow file')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const paths = getPathsOpts();
    const safe = name.replace(/[^a-zA-Z0-9-_]/g, '');
    if (!safe) {
      if (opts.json) console.log(JSON.stringify({ ok: false, error: 'Invalid name' }));
      else throw new Error('Invalid name');
      return;
    }
    fs.mkdirSync(paths.workflowDir, { recursive: true });
    const filePath = path.join(paths.workflowDir, `${safe}.lobster`);
    if (fs.existsSync(filePath)) {
      if (opts.json) console.log(JSON.stringify({ ok: false, error: 'Workflow already exists' }));
      else throw new Error('Workflow already exists');
      return;
    }
    fs.writeFileSync(filePath, `name: ${safe}\nsteps: []\n`, 'utf8');
    jsonOut({ ok: true, name: safe }, opts);
    if (!opts.json) console.log(`Created ${safe}.lobster`);
  });

workflowsCmd
  .command('remove <name>')
  .description('Delete a workflow file')
  .option('--json', 'Output JSON')
  .action((name, opts) => {
    const paths = getPathsOpts();
    const safe = name.replace(/[^a-zA-Z0-9-_]/g, '');
    const filePath = path.join(paths.workflowDir, `${safe}.lobster`);
    if (!fs.existsSync(filePath)) {
      if (opts.json) console.log(JSON.stringify({ ok: false, error: 'Not found' }));
      else throw new Error('Workflow not found');
      return;
    }
    fs.unlinkSync(filePath);
    jsonOut({ ok: true, name: safe }, opts);
    if (!opts.json) console.log(`Removed ${safe}.lobster`);
  });

// --- Cron (read-only from file) ---
const cronCmd = program.command('cron').description('Cron jobs (list from file; use openclaw cron for add/remove)');

cronCmd
  .command('list')
  .description('List cron jobs from ~/.openclaw/cron/jobs.json')
  .option('--json', 'Output JSON')
  .action((opts) => {
    const paths = getPathsOpts();
    if (!fs.existsSync(paths.cronJobsPath)) {
      jsonOut({ jobs: [] }, opts);
      if (!opts.json) console.log('No cron jobs.');
      return;
    }
    const JSON5 = require('json5');
    const data = JSON5.parse(fs.readFileSync(paths.cronJobsPath, 'utf8'));
    const jobs = data.jobs || [];
    jsonOut({ jobs }, opts);
    if (!opts.json) jobs.forEach((j) => console.log(j.name ?? j.id, j.cron ?? j.schedule));
  });

// --- Auth ---
const authCmd = program.command('auth').description('OpenClaw auth (list only)');

authCmd
  .command('list')
  .description('List model and channel auth status (masked)')
  .option('--json', 'Output JSON')
  .action((opts) => {
    const config = getConfig();
    const models = [];
    const ch = config?.channels ?? {};
    const channels = Object.keys(ch).map((id) => ({ id, configured: true }));
    jsonOut({ models, channels }, opts);
    if (!opts.json) {
      console.log('Channels:', channels.map((c) => c.id).join(', ') || '(none)');
    }
  });

program.parse();
