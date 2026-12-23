import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { block, json, write, writeJSON, read, hash, projectPath, slug } from './core.ts';

export function bootstrap(root: string, id: string, target: string, profile: string, acceptedCommit: string) {
  const dir = projectPath(root, id), p = block(path.join(dir, 'project.md'));
  if (!['selected', 'bootstrapped'].includes(p.state) || !p.selected) throw new Error('An explicit selected route is required.');
  if (!/^[a-f0-9]{40}$/.test(acceptedCommit)) throw new Error('Supply the exact accepted central commit.');
  if (p.selected.assessment !== p.assessment?.revision) throw new Error('Selection is not the current assessment. Use a checkout of the selected assessment.');
  for (const file of ['project.md', 'case-study.md', 'decisions.md']) {
    const revision = spawnSync('git', ['show', `${acceptedCommit}:projects/${id}/${file}`], { cwd: root, encoding: 'utf8' });
    if (revision.status !== 0 || revision.stdout !== read(path.join(dir, file))) throw new Error(`Accepted commit is missing or does not match ${file}. Use the exact accepted checkout.`);
  }
  const spec = json(path.join(root, 'templates/bootstrap', slug(profile) + '.json'));
  const destination = path.resolve(target), rootPath = path.resolve(root);
  if (destination === rootPath || rootPath.startsWith(destination + path.sep) || destination.startsWith(rootPath + path.sep)) throw new Error('Use a target outside the central repository.');
  const manifestPath = path.join(destination, '.ozeylab-bootstrap.json');
  const basis = { project: p.id, selected: p.selected, profile, acceptedCommit, caseHash: hash(read(path.join(dir, 'case-study.md'))) };
  if (fs.existsSync(destination)) {
    if (!fs.existsSync(manifestPath)) throw new Error('Target exists without a matching bootstrap manifest.');
    const old = json(manifestPath);
    if (JSON.stringify(old.basis) !== JSON.stringify(basis)) throw new Error('Target belongs to a different bootstrap basis.');
    if (!old.files.every((f: string) => fs.existsSync(path.join(destination, f)))) throw new Error('Incomplete scaffold. Restore missing files from the recorded basis before resuming.');
    return { target: destination, status: 'existing-scaffold', overwrite: false };
  }
  const commercial = p.objective !== 'noncommercial';
  const launch = commercial ? 'commercial-launch-spec.md' : 'launch-spec.md';
  const selection = `Use only option **${p.selected.option}** from the [accepted case](case-study-snapshot.md) (${p.selected.assessment}).`;
  const outcome = commercial
    ? 'Identify the buyer and user. Define the paid outcome and evidence of delivery and payment.'
    : 'Identify the user. Define the first useful operational outcome and evidence of actual use.';
  const content: Record<string, string> = {
    'README.md': `# ${p.name}\n\n${p.description ?? 'Selected ozeylab project.'}\n\nStatus: initial workspace; bootstrap stages remain to be executed.\n\nRead [the bootstrap plan](docs/research-logs/bootstrap.md), [operating model](docs/operating-model-spec.md) and [launch specification](docs/${launch}).\n`,
    'AGENTS.md': '# Working rules\n\nRead the bootstrap plan and specifications. Preserve the accepted case snapshot as history. Record checks before claiming completion. Current execution specifications belong here. Use the central case for comparative decisions. Follow the commit and verification rules in the bootstrap plan.\n',
    'docs/case-study-snapshot.md': '# Historical accepted case snapshot\n\nCentral record: projects/' + id + '/case-study.md\nAccepted commit: ' + acceptedCommit + '\nAssessment: ' + p.selected.assessment + '\nSelected option: ' + p.selected.option + '\n\n' + read(path.join(dir, 'case-study.md')),
    'docs/operating-model-spec.md': `# Operating model

Selected profile: ${spec.title}

${selection}
${outcome}

## Delivery

For each step, assign work to the operator, user, software or AI where appropriate.
Name who checks errors, approves exceptions and takes over if a step fails.
Define capacity, quality and handover. Require evidence of reliability and user
trust before transferring responsibility.

## Starting contents

${spec.requiredContents}

## Verification

${spec.acceptance}
`,
    [`docs/${launch}`]: `# Launch specification

Status: planned. ${selection}
Use a proposed pilot only if it tests that option.

## First outcome

Define the smallest deliverable that meets the [operating model](operating-model-spec.md).
Before testing, specify the claim, sample, duration, cash and time limits,
success threshold and stop condition. Record dated results separately from targets.

## Work and funding

| Milestone | Owner | Dependencies | Cash | Hours | Timing | Exit evidence |
| --- | --- | --- | --- | --- | --- | --- |

Link dated finance assumptions. Separate setup, later development and operations.
Record funding timing, obligations and domain acquisition dependencies.

## Decision thresholds

Use the evidence for each claim to decide when to continue, change, ${commercial ? 'sell, ' : ''}pause or stop.
`,
    'docs/research-logs/bootstrap.md': `# Project bootstrap\n\nStatus: planned. Scaffold generation does not complete these stages.\n\nBasis: ${acceptedCommit}; ${p.selected.assessment}; ${p.selected.option}.\n\n1. Resolve scope, names, domain evidence and acquisition dependencies.\n2. Research and choose the foundation and relevant skills.\n3. Populate the operating model, launch specification and starting deliverables.\n4. Verify: ${spec.acceptance}\n5. Push the authorised GitHub target and read back its exact commit.\n\nFor each stage record inputs, work, outputs, dependencies, budget and exit criteria.\nRecord commands, actual results, failures, run/model information and next work unit.\n\nBefore committing inspect repository history and guidance, run required verification,\nand use feature/fix/docs/chore with an imperative summary. End each AI commit with\none Co-Authored-By trailer naming the verified model and provider noreply address.\n\n## Handover\n\nCentral project: ${id}\nCentral case: projects/${id}/case-study.md\nCentral accepted commit: ${acceptedCommit}\nTarget GitHub URL and commit: not yet verified.\n`,
    ...spec.files
  };
  // Stage in a sibling directory so interrupted generation cannot leave a half-scaffold.
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = fs.mkdtempSync(destination + '.tmp-');
  try {
    for (const [name, text] of Object.entries(content)) write(path.join(temp, name), text);
    writeJSON(path.join(temp, '.ozeylab-bootstrap.json'), { basis, status: 'planned', files: Object.keys(content) });
    fs.renameSync(temp, destination);
  } catch (error) { fs.rmSync(temp, { recursive: true, force: true }); throw error; }
  return { target: destination, status: 'scaffold-created', files: Object.keys(content), completion: 'Bootstrap execution and GitHub verification remain required.' };
}
