import fs from 'node:fs';
import { lock, read, write, writeJSON } from './core.ts';
import { prepare, propose, publishers, reportMonth } from './opportunities.ts';
import { researchSchema, reviewSchema } from './opportunity-schema.ts';

const env = process.env;
const root = process.cwd();
const phase = process.argv[2];
const date = phase === 'start' ? new Date().toISOString().slice(0, 10) : env.RESEARCH_DATE!;
const month = reportMonth(date);
const output = (key: string, value: string) => fs.appendFileSync(env.GITHUB_OUTPUT!, key + '=' + value + '\n');

if (phase === 'start') {
  output('date', date);
  output('month', month);
  writeJSON('outputs/research-schema.json', researchSchema);
  write('outputs/research.md', read('processes/monthly-opportunities.md') +
    '\nReport month: ' + month + ' UTC. Assessment date: ' + date +
    '. Input revision: ' + env.GITHUB_SHA + '.\nPublishers: ' + publishers.join(', ') + '.\n');
} else {
  const run = {
    date, commit: env.GITHUB_SHA!, model: env.CODEX_MODEL!, effort: env.CODEX_EFFORT!,
    url: env.GITHUB_SERVER_URL + '/' + env.GITHUB_REPOSITORY + '/actions/runs/' + env.GITHUB_RUN_ID
  };
  if (!env.RESEARCH || Buffer.byteLength(env.RESEARCH) > 90 * 1024) throw new Error('Missing or oversized research output.');
  const batch = prepare(root, run, JSON.parse(env.RESEARCH));
  if (phase === 'review') {
    writeJSON('outputs/review-input.json', batch);
    writeJSON('outputs/review-schema.json', reviewSchema);
  } else if (phase === 'propose') {
    const review = JSON.parse(env.REVIEW || '{}');
    writeJSON('outputs/review.json', review);
    const shortlisted = batch.proposals.map(({ item, decision }) => ({ id: item.id, decision, screen: item.screen, sources: item.sources }));
    writeJSON('outputs/search.json', {
      month, run, searchLog: batch.searchLog, inputRevision: batch.inputRevision, shortlisted, skipped: batch.skipped
    });
    lock(root, () => propose(root, batch, review));
    output('changed', String(batch.proposals.length > 0));
    const rejected = batch.skipped.filter(c => c.decision === 'reject').length;
    const counts = [shortlisted.length + ' proposed', (batch.skipped.length - rejected) + ' deferred', rejected + ' rejected'];
    if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, counts.join(' · ') + '. See search.json for reasons.\n');
    if (!batch.proposals.length) console.log('No qualifying opportunities. Retained the previous catalogue.');
  } else throw new Error('Unknown monthly phase.');
}
