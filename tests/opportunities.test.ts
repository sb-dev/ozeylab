import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { block, json, read, setBlock } from '../scripts/core.ts';
import { prepare, propose, reportMonth } from '../scripts/opportunities.ts';
import { createProject, indexText } from '../scripts/projects.ts';
import { validate } from '../scripts/validate.ts';
import { catalogueHtml } from '../scripts/catalogue.ts';

const run = { date: '2027-01-01', commit: 'a'.repeat(40), url: 'https://example.org/run/1', model: 'fixture', effort: 'fixture' };
const repo = path.resolve(import.meta.dirname, '..');
function workspace(t: any) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ozeylab-monthly-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'templates', 'processes', 'skills', 'package.json']) {
    fs.cpSync(path.join(repo, dir), path.join(root, dir), { recursive: true });
  }
  return root;
}

function research() {
  const terms = { claim: 'Reported adoption', limit: 'Synthetic, no demand evidence', locator: 'Figure 1' };
  const scenarios = json(path.join(repo, 'templates/finance.model.json')).scenarios;
  return { complete: true, searchLog: 'Synthetic search fixture', opportunities: [{
    id: 'check-orders', title: 'Orders <script> & returns', buyer: 'Merchants', problem: 'Delayed orders',
    experiment: 'Compare exports', uncertainty: 'Willingness to pay $&', recommendation: 'service',
    caseStudy: 'Compare [survey] with [data]', ontology: 'Order and payment', synthesis: 'Evidence [survey] [data]',
    sources: [
      { id: 'survey', kind: 'report', publisher: 'Deloitte', title: 'Survey', published: '2026-12-01',
        url: 'https://www.deloitte.com/fixture', ...terms },
      { id: 'data', kind: 'independent', publisher: 'Test source', title: 'Statistics', published: '2026-11-30',
        url: 'https://example.org/statistics', ...terms }
    ],
    finance: ['baseline', 'service'].map(option => ({ option, scenarios, hourlyValue: null }))
  }] };
}
const approval = (inputRevision: string) => ({ result: 'pass', inputRevision, checks: 'Fixture review only', findings: [] });

test('monthly jobs bind separate review to research, produce assessed records and safe public references', t => {
  const root = workspace(t);
  const output = path.join(root, 'step-output');
  const env = {
    PATH: process.env.PATH, GITHUB_OUTPUT: output, GITHUB_SHA: run.commit, GITHUB_RUN_ID: '123',
    GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'test/repo', CODEX_MODEL: run.model,
    CODEX_EFFORT: run.effort, RESEARCH_DATE: run.date, RESEARCH: JSON.stringify(research())
  };
  function step(phase: string, review = '') {
    const result = spawnSync(process.execPath, ['scripts/monthly.ts', phase],
      { cwd: root, encoding: 'utf8', env: { ...env, REVIEW: review } });
    assert.equal(result.status, 0, result.stderr);
  }
  step('start');
  assert.match(read(output), /month=\d{4}-\d\d/);
  assert.equal(json(path.join(root, 'outputs/research-schema.json')).additionalProperties, false);
  step('review');
  const input = json(path.join(root, 'outputs/review-input.json'));
  assert.equal(input.month, '2026-12');
  assert.equal(input.proposals[0].process, 'case-study-create');
  assert.equal(input.proposals[0].options[0].results.results[0].ownerResult, null);
  assert.equal(fs.existsSync(path.join(root, 'projects')), false);
  step('propose', JSON.stringify(approval(input.inputRevision)));
  const dir = path.join(root, 'projects/check-orders');
  const p = block(path.join(dir, 'project.md'));
  assert.equal(p.state, 'assessed');
  assert.equal(p.uncertainty, 'Willingness to pay $&');
  assert.equal(p.selected, null);
  assert.equal(block(path.join(dir, p.assessment.review)).inputRevision, input.inputRevision);
  const entry = block(path.join(dir, '.wiki/source-registry.md')).sources[1].versions[0];
  assert.equal(entry.incorporation, 'incorporated');
  assert.match(read(path.join(dir, 'case-study.md')), new RegExp(entry.sha256));
  assert.equal(json(path.join(dir, entry.path)).locator, 'Figure 1');
  assert.equal(read(path.join(root, 'projects/index.md')), indexText(root));
  const html = read(path.join(root, 'catalogue/index.html'));
  assert.match(html, /December 2026/);
  assert.match(html, /Orders &lt;script&gt; &amp; returns/);
  assert.doesNotMatch(html, /<script>|Fixture review|hourlyValue|caseStudy/);
  for (const source of research().opportunities[0].sources) assert.ok(html.includes('href="' + source.url + '"'));
  assert.deepEqual(validate(root), []);
});

test('reject incomplete searches, missing or misleading citations and unsupported comparisons', t => {
  const root = workspace(t);
  for (const change of [
    (item: any) => item.sources.pop(),
    (item: any) => item.sources[0].published = '2026-11-30',
    (item: any) => item.sources[0].published = '2027-01-01',
    (item: any) => item.sources[0].url = 'https://deloitte.com.example.org/fake',
    (item: any) => item.sources[0].publisher = 'Bain',
    (item: any) => item.sources[1].url = 'javascript:alert(1)',
    (item: any) => item.sources[1].url = 'https://www.deloitte.com/republished',
    (item: any) => item.sources[0].locator = ' ',
    (item: any) => item.synthesis = '[data]',
    (item: any) => item.caseStudy += ' [unknown-report]',
    (item: any) => item.caseStudy = '[survey]',
    (item: any) => item.sources[0].id = '../escape',
    (item: any) => item.finance.pop(),
    (item: any) => item.finance[0].scenarios.pop()
  ]) {
    const data = research();
    change(data.opportunities[0]);
    assert.throws(() => prepare(root, run, data));
  }
  assert.throws(() => prepare(root, run, { ...research(), complete: false }), /Incomplete/);
  assert.throws(() => prepare(root, run, { ...research(), opportunities: Array(3).fill(research().opportunities[0]) }), /too many/);
  assert.equal(reportMonth('2028-03-31'), '2028-02');
});

test('reject changes to reviewed links even if the HTML is regenerated from the edited JSON', t => {
  const root = workspace(t);
  const batch = prepare(root, run, research());
  propose(root, batch, approval(batch.inputRevision));
  const records = path.join(root, 'catalogue/opportunities.json');
  const data = json(records);
  data.opportunities[0].sources[0].url = 'https://www.deloitte.com/another-report';
  fs.writeFileSync(records, JSON.stringify(data));
  assert.match(validate(root).join(' '), /HTML differs/);
  fs.writeFileSync(path.join(root, 'catalogue/index.html'), catalogueHtml(data.month, data.opportunities));
  assert.match(validate(root).join(' '), /references differ/);
});

test('reject a stale or failed review, keep previous edition when no new opportunities qualify', t => {
  const root = workspace(t), batch = prepare(root, run, research());
  const ok = approval(batch.inputRevision);
  const data = research();
  data.opportunities[0].sources[0].claim = 'Different claim';
  assert.throws(() => propose(root, prepare(root, run, data), ok), /review/);
  assert.throws(() => propose(root, batch, { ...ok, result: 'changes' }), /review/);
  assert.throws(() => propose(root, batch, { ...ok, findings: ['gap'] }), /review/);
  assert.equal(fs.existsSync(path.join(root, 'projects')), false);
  propose(root, batch, ok);
  const file = path.join(root, 'catalogue/index.html'), before = read(file);
  const empty = prepare(root, { ...run, date: '2027-02-01' }, { ...data, opportunities: [] });
  propose(root, empty, approval(empty.inputRevision));
  assert.equal(read(file), before);
});

test('refresh stable IDs once, retain history, exclude unrelated, paused or committed projects', t => {
  const root = workspace(t), data = research();
  const item = data.opportunities[0];
  createProject(root, 'unrelated', { description: 'Existing manual project' });
  assert.throws(() => prepare(root, run, { ...data, opportunities: [{ ...item, id: 'unrelated' }] }), /active monthly/);
  const batch = prepare(root, run, data);
  propose(root, batch, approval(batch.inputRevision));
  assert.throws(() => prepare(root, run, data), /active monthly/);
  assert.throws(() => prepare(root, run, { ...data, opportunities: [{ ...item, id: 'copy' }] }), /Duplicate/);
  const dir = path.join(root, 'projects/check-orders');
  const file = path.join(dir, 'project.md'), initial = block(file);
  const next = { ...run, date: '2027-02-01', url: 'https://example.org/run/2' };
  item.sources[0].published = '2027-01-31';
  for (const fields of [{ paused: true }, { state: 'closed' }, { selected: { option: 'service' } }]) {
    setBlock(file, { ...initial, ...fields });
    assert.throws(() => prepare(root, next, data), /active monthly/);
  }
  setBlock(file, initial);
  const old = read(path.join(dir, 'case-study.md'));
  const update = prepare(root, next, data);
  assert.equal(update.proposals[0].process, 'case-study-maintain');
  propose(root, update, approval(update.inputRevision));
  assert.equal(read(path.join(dir, 'assessments/reports-2026-12/case-study.md')), old);
  const sources = block(path.join(dir, '.wiki/source-registry.md')).sources;
  assert.deepEqual(sources[1].versions.map((v: any) => v.status), ['superseded', 'current']);
  assert.equal(sources[2].versions.length, 1);
  assert.deepEqual(validate(root), []);
});

test('sale proceeds require conditional treatment and a no-sale comparison', t => {
  const root = workspace(t), data = research();
  const scenarios = data.opportunities[0].finance[1].scenarios;
  scenarios[1].events.push({ day: 45, order: 0, amount: 1200, kind: 'sale', basis: 'Synthetic sale' });
  assert.throws(() => prepare(root, run, data), /conditional/);
  scenarios[1].conditional = true;
  assert.throws(() => prepare(root, run, data), /no-sale/);
  scenarios.push({ ...scenarios[0], id: 'no-sale' });
  const result = prepare(root, run, data).proposals[0].options[1].results;
  assert.equal(result.results.find((x: any) => x.scenario === 'central').conditional, true);
});

test('a merged monthly case does not queue more work until new evidence arrives', t => {
  const root = workspace(t);
  const event = path.join(root, 'event.json');
  fs.copyFileSync(path.join(repo, 'automation.json'), path.join(root, 'automation.json'));
  const env = {
    PATH: process.env.PATH, GITHUB_EVENT_NAME: 'push', GITHUB_EVENT_PATH: event, GITHUB_REF: 'refs/heads/main',
    GIT_AUTHOR_NAME: 'Test fixture', GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test fixture', GIT_COMMITTER_EMAIL: 'test@example.invalid'
  };
  function execute(program: string, ...args: string[]) {
    const result = spawnSync(program, args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  execute('git', 'init', '-q');
  const snapshot = () => execute('git', 'commit-tree', execute('git', 'write-tree'), '-m', 'Synthetic fixture');
  fs.writeFileSync(event, JSON.stringify({ before: snapshot(), repository: { default_branch: 'main' } }));
  const batch = prepare(root, run, research());
  propose(root, batch, approval(batch.inputRevision));
  function queue() {
    execute('git', 'add', 'projects');
    execute('git', 'update-ref', 'HEAD', snapshot());
    execute(process.execPath, 'scripts/automation.ts');
    return json(path.join(root, 'outputs/queue.json'));
  }
  assert.deepEqual(queue(), []);
  fs.writeFileSync(path.join(root, 'projects/check-orders/sources/extra.md'), 'New material');
  assert.deepEqual(queue().map((entry: any) => entry.id), ['check-orders']);
});
