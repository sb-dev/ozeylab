// An initial offer can lead to several different operating families.
export const categories = [
  'Productised B2B service', 'Brokerage', 'Vertical SaaS', 'Intelligence subscription',
  'Managed compliance', 'Media or community', 'Physical goods', 'Back-office service', 'Creative service'
];
export const criteria = [
  'Upfront cost', 'Scope', 'Marketability', 'Potential return', 'Workflow clarity',
  'Niche', 'Maintainability', 'Software and AI leverage', 'Sales viability'
];
export const verdicts = ['pass', 'concern', 'fail'];

type Check = { criterion: string, verdict: string, reason: string };
export type Screen = {
  user: string, niche: string, workflow: string, outcome: string, alternative: string,
  category: string, workflowClass: string, mode: string, control: string, priority: string, checks: Check[]
};
export type Pilot = {
  option: string, action: string, unit: string, success: string, minimum: number, sample: number, days: number,
  maxSpendGBP: number, maxHours: number, stop: string
};

export function required(...values: string[]) {
  if (values.some(v => typeof v !== 'string' || !v.trim() || v.includes('\0'))) throw new Error('Missing research field.');
}

// Only the writer may construct links from checked source records.
export function citations(text: string, known: Set<string>) {
  if (/\]\s*\(|\]\[|^\s*\[[^\]\n]+\]:|<(?:a|img)\b|https?:\/\//im.test(text)) {
    throw new Error('Use source IDs in text. The writer appends the links.');
  }
  const cited = new Set<string>();
  for (const [, id] of text.matchAll(/\[([a-z0-9-]+)\]/gi)) {
    if (!known.has(id)) throw new Error('Unknown source ID: ' + id);
    cited.add(id);
  }
  return cited;
}

export function screenCandidate(s: Screen, sources: { id: string, kind: string, published: string }[], month: string) {
  required(s.user, s.niche, s.workflow, s.outcome, s.alternative, s.workflowClass, s.mode, s.control, s.priority);
  if (!categories.includes(s.category)) throw new Error('Unknown business category.');
  const remaining = new Set(criteria);
  const ids = new Set(sources.map(source => source.id));
  const cited = new Set<string>();
  citations([s.alternative, s.workflowClass, s.mode, s.control, s.priority].join('\n'), ids);
  for (const { criterion, verdict, reason } of s.checks) {
    required(reason);
    if (!remaining.delete(criterion) || !verdicts.includes(verdict)) throw new Error('Invalid or repeated screening check.');
    for (const id of citations(reason, ids)) cited.add(id);
  }
  if (remaining.size) throw new Error('Missing checks: ' + [...remaining].join(', '));
  if (!sources.some(s => s.kind === 'report' && s.published.startsWith(month) && cited.has(s.id))) {
    throw new Error('Cite the new report in the screening reasons.');
  }
  if (s.checks.some(c => c.verdict === 'fail')) return 'reject';
  const concerns = s.checks.filter(c => c.verdict === 'concern');
  if (concerns.some(c => c.criterion === 'Scope' || c.criterion === 'Niche')) return 'defer';
  return concerns.length ? 'conditional' : 'test';
}

export function checkPilot(p: Pilot) {
  required(p.option, p.action, p.unit, p.success, p.stop);
  if (![p.minimum, p.sample, p.days].every(n => Number.isSafeInteger(n) && n > 0) || p.minimum > p.sample ||
      !Number.isFinite(p.maxSpendGBP) || p.maxSpendGBP < 0 || !Number.isFinite(p.maxHours) || p.maxHours <= 0) {
    throw new Error('Invalid pilot threshold, duration or proposed limits.');
  }
}

export function testPlan(p: Pilot) {
  const window = p.days === 1 ? 'one day' : p.days + ' days';
  return p.action + ' At least ' + p.minimum + ' of ' + p.sample + ' ' + p.unit +
    ' must ' + p.success + ' within ' + window + '. ' + p.stop;
}

const cell = (value: string) => value.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();

export function screenMarkdown(s: Screen, buyer: string, decision: string, p: Pilot, uncertainty: string) {
  return [
    '## Opportunity screen', '',
    '- Initial offer (' + s.category + ') — ' + s.outcome,
    '- Niche — ' + s.niche, '- Buyer — ' + buyer, '- User — ' + s.user,
    '- Workflow (' + s.workflowClass + ') — ' + s.workflow, '- Current alternative — ' + s.alternative,
    '- Delivery — ' + s.mode, '- Risk and oversight — ' + s.control, '- Priority — ' + s.priority, '',
    '| Criterion | Finding | Reason |', '| --- | --- | --- |',
    ...s.checks.map(c => '| ' + c.criterion + ' | ' + c.verdict + ' | ' + cell(c.reason) + ' |'),
    '', '## Proposed pilot', '',
    'Option ' + p.option + ' (' + decision + '). ' + uncertainty, '', testPlan(p), '',
    'Proposed limits of £' + p.maxSpendGBP + ' and ' + p.maxHours + ' owner hours. No spend authorised.'
  ].join('\n');
}
