import fs from 'node:fs';
import path from 'node:path';
import { block, files, hash, projectDirs, projectPath, read, setBlock, slug, write, writeJSON } from './core.ts';
import { archiveAssessment, createProject, indexText, ingest } from './projects.ts';
import { calculate } from './finance.ts';
import { catalogueHtml, type Card } from './catalogue.ts';
import { checkPilot, citations, required, screenCandidate, screenMarkdown, testPlan } from './screen.ts';
import { validate } from './validate.ts';

export const publishers = [
  'mckinsey.com', 'bain.com', 'deloitte.com', 'accenture.com', 'ey.com', 'kpmg.com',
  'pwc.com', 'pwc.co.uk', 'capgemini.com', 'oliverwyman.com', 'thoughtworks.com', 'bdo.co.uk'
];

type Run = { date: string, commit: string, url: string, model: string, effort: string };

export function reportMonth(date: string) {
  const d = new Date(date);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}

function problemKey(item: { buyer: string, problem: string }) {
  return (item.buyer + ' ' + item.problem).toLowerCase().replace(/\s+/g, ' ').trim();
}

function checkSources(sources: any[], month: string) {
  const ids = new Set(['description']), urls = new Set();
  for (const s of sources) {
    required(s.id, s.title, s.publisher, s.url, s.published, s.locator, s.claim, s.limit);
    citations([s.publisher, s.title, s.locator, s.claim, s.limit].join('\n'), new Set());
    const url = new URL(s.url);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname === '/' ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname) || /[\s<>]/.test(s.url)) {
      throw new Error('Use a direct public HTTPS source URL.');
    }
    if (/(^|\.)bcg\.com$/.test(url.hostname)) throw new Error('Restricted research is outside this public workflow.');
    const publisher = publishers.find(host => url.hostname === host || url.hostname.endsWith('.' + host));
    if (s.kind !== (publisher ? 'report' : 'independent')) throw new Error('Incorrect source type or publisher.');
    const brand = s.publisher.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (publisher && !brand.includes(publisher.split('.')[0]) &&
        !(publisher === 'ey.com' && brand.includes('ernstyoung')) &&
        !(publisher.startsWith('pwc.') && brand.includes('pricewaterhousecoopers'))) {
      throw new Error('Report publisher does not match the original site.');
    }
    if (new Date(s.published).toISOString().slice(0, 10) !== s.published || s.published.slice(0, 7) > month) {
      throw new Error('Invalid source date or publication after the reporting period.');
    }
    const page = url.origin + url.pathname.replace(/\/$/, '');
    if (ids.has(slug(s.id)) || urls.has(page)) throw new Error('Duplicate source ID or page.');
    ids.add(s.id);
    urls.add(page);
  }
}

function checkAssessment(item: any) {
  const { caseStudy, synthesis, ontology, sources, pilot } = item;
  required(caseStudy, synthesis, ontology, item.uncertainty, item.recommendation);
  checkPilot(pilot);
  if (!sources.some((s: any) => s.kind === 'independent')) throw new Error('Need independent evidence.');
  const ids = new Set<string>(sources.map((s: any) => s.id));
  citations(ontology, ids);
  citations([item.uncertainty, testPlan(pilot)].join('\n'), new Set());
  for (const text of [caseStudy, synthesis]) {
    if (citations(text, ids).size !== ids.size) {
      throw new Error('Cite each source ID in both the case study and synthesis.');
    }
  }
}

function financials(item: any, assessment: string, decisionDate: string) {
  const names = new Set();
  const options = item.finance.map((option: any) => {
    required(option.option);
    if (names.has(slug(option.option))) throw new Error('Repeated finance option.');
    names.add(option.option);
    const model = { ...option, assessment, decisionDate, currency: 'GBP', ownership: 'wholly-owned', horizons: [90, 365, 1095] };
    const results = calculate(model);
    const sale = (scenario: any) => scenario.events.some((event: any) => event.kind === 'sale');
    if (model.scenarios.some(sale)) {
      if (model.scenarios.some((s: any) => sale(s) && s.conditional !== true) ||
          !model.scenarios.some((s: any) => s.id === 'no-sale' && !sale(s) && s.events.length && s.hours?.length)) {
        throw new Error('Sale proceeds must be conditional and include a no-sale scenario.');
      }
    }
    for (const id of ['downside', 'central', 'upside']) {
      const scenario = model.scenarios.find((s: any) => s.id === id);
      if (!scenario?.events.length || !scenario.hours?.length) throw new Error('Missing scenario, cash or owner hours.');
    }
    return { model, results };
  });
  if (names.size < 2 || !names.has('baseline') || !names.has(item.recommendation)) {
    throw new Error('Model a baseline, an alternative and the recommended option.');
  }
  if (item.pilot.option === 'baseline' || !names.has(item.pilot.option)) throw new Error('Pilot needs a modelled alternative.');
  return options;
}

// Both jobs reconstruct exactly the same review input from trusted code at the event SHA.
export function prepare(root: string, run: Run, data: any) {
  const month = reportMonth(run.date);
  required(data.searchLog, run.url, run.commit, run.model, run.effort);
  if (data.complete !== true || !Array.isArray(data.candidates) || data.candidates.length > 6) {
    throw new Error('Incomplete search or too many candidates.');
  }
  const projects = projectDirs(root).map(d => block(path.join(d, 'project.md')));
  const seen = new Set();
  const assessment = 'reports-' + month;
  const proposals = [], skipped = [];
  for (const { assessment: detail, ...candidate } of data.candidates) {
    required(candidate.id, candidate.title, candidate.problem, candidate.buyer);
    const id = slug(candidate.id);
    const key = problemKey(candidate);
    if (seen.has(id) || seen.has(key) || projects.some(p => p.id !== id && p.discovery?.key === key)) {
      throw new Error('Duplicate opportunity. Reuse its stable ID.');
    }
    seen.add(id);
    seen.add(key);
    checkSources(candidate.sources, month);
    const screen = candidate.screen;
    const decision = screenCandidate(screen, candidate.sources, month);
    citations([candidate.title, candidate.buyer, candidate.problem, screen.user, screen.niche,
      screen.workflow, screen.outcome].join('\n'), new Set());
    if (decision === 'reject' || decision === 'defer' || detail === null) {
      skipped.push({ ...candidate, decision: decision === 'reject' ? 'reject' : 'defer' });
      continue;
    }
    if (proposals.length === 2) throw new Error('Too many full assessments.');
    const item = { ...detail, ...candidate };
    const old = projects.find(p => p.id === id);
    if (old && (old.state !== 'assessed' || old.paused || old.selected || old.target ||
        !old.discovery || old.discovery.month >= month || old.discovery.key !== key || old.description !== item.problem ||
        old.assessment?.revision !== 'reports-' + old.discovery.month)) {
      throw new Error('Only earlier active monthly assessments can be refreshed.');
    }
    checkAssessment(item);
    const options = financials(item, assessment, run.date);
    proposals.push({ item, decision, process: old ? 'case-study-maintain' : 'case-study-create', options });
  }
  const input = { run, month, assessment, searchLog: data.searchLog, skipped, proposals };
  return { ...input, inputRevision: hash(JSON.stringify(input)) };
}

type Batch = ReturnType<typeof prepare>;

function record(root: string, batch: Batch, proposal: any, review: any): Card {
  const { item, options } = proposal;
  const { run, month, assessment } = batch;
  const { id, title, buyer, problem, screen, pilot, uncertainty } = item;
  const experiment = testPlan(pilot);
  const dir = projectPath(root, id);
  const local = (file: string) => path.join(dir, file);
  if (proposal.process === 'case-study-create') {
    createProject(root, id, { description: problem });
  } else {
    archiveAssessment(root, id);
    for (const file of files(local('finance'))) {
      if (/\.(model|results)\.json$/.test(file)) fs.unlinkSync(file);
    }
  }

  const references = [];
  for (const note of item.sources) {
    const file = path.join(root, 'outputs', id, note.id + '.json');
    writeJSON(file, note);
    ingest(root, id, file, note.id, 'research');
  }
  const registry = block(local('.wiki/source-registry.md'));
  for (const source of registry.sources) {
    const v = source.versions.at(-1);
    const s = item.sources.find((note: any) => note.id === source.id);
    if (!s && source.id !== 'description') continue;
    if (s) {
      v.limitations = [s.limit];
      const link = s.url.replaceAll('(', '%28').replaceAll(')', '%29');
      references.push('- [' + s.id + '](' + link + ') · ' + s.publisher + ' · ' + s.title + ' · ' +
        s.published + ' · ' + s.locator + ' · Source note ' + v.sha256);
    }
    if (v.incorporation === 'incorporated') continue;
    v.incorporation = 'incorporated';
    v.affectedPages = ['case-study.md', 'wiki/index.md'];
    v.run = run.url;
  }
  setBlock(local('.wiki/source-registry.md'), registry);
  const refs = '\n\n## References\n\n' + references.join('\n') + '\n';
  const summary = screenMarkdown(screen, buyer, proposal.decision, pilot, uncertainty);
  const study = item.caseStudy + '\n\n' + summary + refs;
  write(local('case-study.md'), study);
  write(local('wiki/ontology.md'), item.ontology + '\n');
  write(local('wiki/index.md'), '[Ontology](ontology.md)\n\n' + item.synthesis + refs);
  for (const { model, results } of options) {
    writeJSON(local('finance/' + model.option + '.model.json'), model);
    writeJSON(local('finance/' + model.option + '.results.json'), results);
  }

  // Only public fields and supporting references belong in the catalogue.
  const sources = item.sources.map(({ publisher, title, url, published, locator, claim, limit }: any) =>
    ({ publisher, title, url, published, locator, claim, limit }));
  const card = {
    id, title, buyer, user: screen.user, niche: screen.niche, workflow: screen.workflow,
    outcome: screen.outcome, problem, experiment, uncertainty, sources
  };
  const reviewPath = 'reviews/' + assessment + '.md';
  const evidence = { ...review, assessment, reviewer: 'Codex ' + run.model, ...run, caseHash: hash(study), cardHash: hash(JSON.stringify(card)) };
  write(local(reviewPath), '# Assessment review\n\n' + fence(evidence));
  const p = block(local('project.md'));
  const next = new Date(run.date);
  next.setUTCDate(next.getUTCDate() + p.review.cadenceDays);
  p.review.nextDate = next.toISOString().slice(0, 10);
  Object.assign(p, {
    state: 'assessed', assessment: { revision: assessment, date: run.date, review: reviewPath },
    recommendation: item.recommendation, uncertainty, nextAction: pilot.action,
    discovery: { month, key: problemKey(item) }
  });
  setBlock(local('project.md'), p);
  const log = local('.wiki/maintenance-log.md');
  write(log, read(log) + '\n## ' + assessment + '\n\n' + fence({
    ...run, process: proposal.process, inputRevision: batch.inputRevision, searchLog: batch.searchLog,
    sources: item.sources.map((s: any) => s.id), options: options.map((o: any) => o.model.option), reviewPath
  }));
  return card;
}

function fence(value: unknown) {
  return '```json\n' + JSON.stringify(value, null, 2) + '\n```\n';
}

export function propose(root: string, batch: Batch, review: any) {
  required(review.checks);
  if (review.inputRevision !== batch.inputRevision || review.result !== 'pass' ||
      !Array.isArray(review.findings) || review.findings.length) throw new Error('Independent review missing, stale or failed.');
  if (!batch.proposals.length) return;
  const cards = batch.proposals.map((p: any) => record(root, batch, p, review));
  writeJSON(path.join(root, 'catalogue/opportunities.json'), { month: batch.month, opportunities: cards });
  write(path.join(root, 'catalogue/index.html'), catalogueHtml(batch.month, cards));
  const errors = validate(root);
  if (errors.length) throw new Error(errors.join('\n'));
  write(path.join(root, 'projects/index.md'), indexText(root));
}
