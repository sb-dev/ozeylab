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
import { criteria } from '../scripts/screen.ts';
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
  return { complete: true, searchLog: 'Synthetic search fixture', candidates: [{
    id: 'check-orders', title: 'Orders <script> & returns', buyer: 'Merchants', problem: 'Delayed orders',
    screen: {
      user: 'Dispatch clerks', workflow: 'Match orders to payments', niche: 'Wholesale bakers',
      outcome: 'Find missed orders before dispatch', alternative: 'Manual lookup', category: 'Back-office service',
      workflowClass: 'Document processing', mode: 'Operator checks matches', control: 'Clerk confirms exceptions',
      priority: 'Check the manual workload first',
      checks: criteria.map(criterion => ({
        criterion, verdict: criterion === 'Sales viability' ? 'concern' : 'pass',
        reason: criterion === 'Workflow clarity' ? 'Manual checks [survey]' : 'Fixture assumption'
      }))
    },
    sources: [
      { id: 'survey', kind: 'report', publisher: 'Deloitte', title: 'Survey', published: '2026-12-01',
        url: 'https://www.deloitte.com/fixture', ...terms },
      { id: 'data', kind: 'independent', publisher: 'Test source', title: 'Statistics', published: '2026-11-30',
        url: 'https://example.org/statistics', ...terms }
    ],
    assessment: {
      pilot: {
        option: 'service', action: 'Offer a reconciliation report.', minimum: 2, sample: 5, days: 14,
        unit: 'bakers', success: 'pay for a report', maxSpendGBP: 35, maxHours: 4, stop: 'Stop if fewer pay.'
      },
      uncertainty: 'Willingness to pay $&', recommendation: 'service', caseStudy: 'Compare [survey] with [data]',
      ontology: 'Order and payment', synthesis: 'Evidence [survey] [data]',
      finance: ['baseline', 'service'].map(option => ({ option, scenarios, hourlyValue: null }))
    }
  }] };
}
const approval = (inputRevision: string) => ({ result: 'pass', inputRevision, checks: 'Fixture review only', findings: [] });

function monthly(root: string, data: unknown) {
  const output = path.join(root, 'step-output');
  const env = {
    PATH: process.env.PATH, GITHUB_OUTPUT: output, GITHUB_SHA: run.commit, GITHUB_RUN_ID: '123',
    GITHUB_STEP_SUMMARY: path.join(root, 'summary'),
    GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'test/repo', CODEX_MODEL: run.model,
    CODEX_EFFORT: run.effort, RESEARCH_DATE: run.date, RESEARCH: JSON.stringify(data)
  };
  function step(phase: string, review = '') {
    const result = spawnSync(process.execPath, ['scripts/monthly.ts', phase],
      { cwd: root, encoding: 'utf8', env: { ...env, REVIEW: review } });
    assert.equal(result.status, 0, result.stderr);
  }
  return { step, output, summary: env.GITHUB_STEP_SUMMARY };
}

test('monthly jobs bind separate review to research, produce assessed records and safe public references', t => {
  const root = workspace(t);
  const { step, output } = monthly(root, research());
  step('start');
  assert.match(read(output), /month=\d{4}-\d\d/);
  assert.equal(json(path.join(root, 'outputs/research-schema.json')).additionalProperties, false);
  step('review');
  const input = json(path.join(root, 'outputs/review-input.json'));
  assert.equal(input.month, '2026-12');
  assert.equal(input.proposals[0].decision, 'conditional');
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
  assert.match(html, /Dispatch clerks/);
  assert.match(html, /2 of 5 bakers must pay for a report within 14 days/);
  assert.doesNotMatch(html, /<script>|Fixture review|hourlyValue|caseStudy|Sales viability|£35|Fixture assumption/);
  const study = read(path.join(dir, 'case-study.md'));
  assert.match(study, /Sales viability \| concern/);
  assert.match(study, /£35 and 4 owner hours/);
  assert.match(study, /## Proposed pilot/);
  for (const source of research().candidates[0].sources) assert.ok(html.includes('href="' + source.url + '"'));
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
    (item: any) => item.screen.checks[0].reason = '[survey](https://different.example/false)',
    (item: any) => item.screen.priority = 'See [uncited]',
    (item: any) => item.assessment.pilot.action = '[survey](//wrong.example)',
    (item: any) => item.assessment.synthesis = '[data]',
    (item: any) => item.assessment.caseStudy += ' [unknown-report]',
    (item: any) => item.assessment.caseStudy = '[survey]',
    (item: any) => item.sources[0].id = '../escape',
    (item: any) => item.assessment.finance.pop(),
    (item: any) => item.assessment.finance[0].scenarios.pop()
  ]) {
    const data = research();
    change(data.candidates[0]);
    assert.throws(() => prepare(root, run, data));
  }
  assert.throws(() => prepare(root, run, { ...research(), complete: false }), /Incomplete/);
  assert.throws(() => prepare(root, run, { ...research(), candidates: Array(7).fill(research().candidates[0]) }), /too many/);
  assert.equal(reportMonth('2028-03-31'), '2028-02');
});

test('screen cases independently before finance and bind skipped candidates to the review', t => {
  const root = workspace(t);
  const kept = research().candidates[0];
  const rejected = research().candidates[0];
  rejected.screen.category = 'Physical goods';
  rejected.screen.checks[0] = { criterion: 'Upfront cost', verdict: 'fail', reason: 'Stock exceeds a firm limit' };
  rejected.assessment.finance = []; // A failed screen must never run the financial model.
  const held = research().candidates[0];
  held.screen.checks.find(c => c.criterion === 'Niche')!.verdict = 'concern';
  held.sources.pop(); // A report alone can explain a deferral.
  const data = { ...research(), candidates: [
    { ...rejected, id: 'bulk-orders', problem: 'Expensive stock' },
    { ...held, id: 'broad', problem: 'Unclear audience', assessment: null },
    kept
  ] };
  const batch = prepare(root, run, data);
  assert.deepEqual(batch.skipped.map(c => c.decision), ['reject', 'defer']);
  assert.deepEqual(batch.proposals.map(p => p.item.id), [kept.id]);
  const ok = approval(batch.inputRevision);
  held.screen.priority = 'Different reason';
  assert.throws(() => propose(root, prepare(root, run, data), ok), /stale/);
  const fresh = prepare(root, run, data);
  propose(root, fresh, approval(fresh.inputRevision));
  assert.deepEqual(fs.readdirSync(path.join(root, 'projects')).sort(), ['check-orders', 'index.md']);
  assert.doesNotMatch(read(path.join(root, 'catalogue/opportunities.json')), /bulk-orders|Unclear audience/);
});

test('a screen with no finalists records reasons without publishing an edition', t => {
  const root = workspace(t), candidate = research().candidates[0];
  const { step, output, summary } = monthly(root, { ...research(), candidates: [{ ...candidate, assessment: null }] });
  step('review');
  const batch = json(path.join(root, 'outputs/review-input.json'));
  step('propose', JSON.stringify(approval(batch.inputRevision)));
  assert.equal(json(path.join(root, 'outputs/search.json')).skipped[0].screen.priority, candidate.screen.priority);
  assert.match(read(summary), /0 proposed · 1 deferred · 0 rejected/);
  assert.match(read(output), /changed=false/);
  assert.equal(fs.existsSync(path.join(root, 'projects')), false);
  assert.equal(fs.existsSync(path.join(root, 'catalogue')), false);
});

test('require nine distinct findings, report support and a bounded test for a modelled route', t => {
  const root = workspace(t);
  for (const change of [
    (s: any) => s.user = ' ',
    (s: any) => s.category = 'Everything',
    (s: any) => s.control = '',
    (s: any) => s.checks.pop(),
    (s: any) => s.checks[1] = s.checks[0],
    (s: any) => s.checks[1].reason = '',
    (s: any) => s.checks[0].verdict = 'probably',
    (s: any) => s.checks[0].reason = 'Reference [missing]',
    (s: any) => s.checks.forEach((c: any) => c.reason = 'No report')
  ]) {
    const data = research();
    change(data.candidates[0].screen);
    assert.throws(() => prepare(root, run, data));
  }
  for (const invalid of [
    { option: 'baseline' }, { option: 'unpriced' }, { sample: 0 }, { minimum: 6 }, { minimum: 0 },
    { days: 0 }, { sample: 2.5 }, { stop: ' ' }, { maxSpendGBP: -1 }, { maxHours: null }, { unit: '' }
  ]) {
    const data = research();
    Object.assign(data.candidates[0].assessment.pilot, invalid);
    assert.throws(() => prepare(root, run, data));
  }
});

test('keep a creative service eligible, cap full assessments and detect changed case evidence', t => {
  const root = workspace(t), candidate = research().candidates[0];
  candidate.screen.category = 'Creative service';
  candidate.screen.control = 'Editor approves the cut within two revision rounds';
  candidate.screen.checks.forEach(c => c.verdict = 'pass');
  const data = { ...research(), candidates: ['a', 'b', 'c'].map(id => ({ ...candidate, id, problem: id })) };
  assert.throws(() => prepare(root, run, data), /Too many full/);
  data.candidates.pop();
  const batch = prepare(root, run, data);
  assert.deepEqual(batch.proposals.map(p => p.decision), ['test', 'test']);
  propose(root, batch, approval(batch.inputRevision));
  const file = path.join(root, 'projects/a/case-study.md');
  assert.match(read(file), /Editor approves the cut/);
  fs.writeFileSync(file, read(file).replace('2 of 5', '1 of 5'));
  assert.match(validate(root).join(' '), /Monthly case differs/);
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
  data.candidates[0].sources[0].claim = 'Different claim';
  assert.throws(() => propose(root, prepare(root, run, data), ok), /review/);
  assert.throws(() => propose(root, batch, { ...ok, result: 'changes' }), /review/);
  assert.throws(() => propose(root, batch, { ...ok, findings: ['gap'] }), /review/);
  assert.equal(fs.existsSync(path.join(root, 'projects')), false);
  propose(root, batch, ok);
  const file = path.join(root, 'catalogue/index.html'), before = read(file);
  const empty = prepare(root, { ...run, date: '2027-02-01' }, { ...data, candidates: [] });
  propose(root, empty, approval(empty.inputRevision));
  assert.equal(read(file), before);
});

test('refresh stable IDs once, retain history, exclude unrelated, paused or committed projects', t => {
  const root = workspace(t), data = research();
  const item = data.candidates[0];
  createProject(root, 'unrelated', { description: 'Existing manual project' });
  assert.throws(() => prepare(root, run, { ...data, candidates: [{ ...item, id: 'unrelated' }] }), /active monthly/);
  const batch = prepare(root, run, data);
  propose(root, batch, approval(batch.inputRevision));
  assert.throws(() => prepare(root, run, data), /active monthly/);
  assert.throws(() => prepare(root, run, { ...data, candidates: [{ ...item, id: 'copy' }] }), /Duplicate/);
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
  const scenarios = data.candidates[0].assessment.finance[1].scenarios;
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
