import { categories, criteria, verdicts } from './screen.ts';

// Codex structured output. Only the trusted writer creates files or lifecycle records.
const object = (properties: Record<string, unknown>) => ({
  type: 'object', additionalProperties: false, required: Object.keys(properties), properties
});
const array = (items: unknown) => ({ type: 'array', items });
const text = { type: 'string' };
const number = { type: ['number', 'null'] };
const integer = { type: 'integer' };
const source = object({
  id: text, kind: { type: 'string', enum: ['report', 'independent'] },
  publisher: text, title: text, url: text, published: text, locator: text, claim: text, limit: text
});
const option = object({
  option: text, hourlyValue: number,
  scenarios: array(object({
    id: text, conditional: { type: 'boolean' }, events: array(object({ day: integer, order: integer, kind: text, amount: number, basis: text })),
    hours: array(object({ day: integer, hours: number, basis: text }))
  }))
});
const choice = (values: string[]) => ({ type: 'string', enum: values });
const screen = object({
  user: text, niche: text, workflow: text, outcome: text, alternative: text,
  category: choice(categories), workflowClass: text, mode: text, control: text, priority: text,
  checks: array(object({ criterion: choice(criteria), verdict: choice(verdicts), reason: text }))
});
const pilot = object({
  option: text, action: text, unit: text, success: text, minimum: integer, sample: integer, days: integer,
  maxSpendGBP: { type: 'number' }, maxHours: { type: 'number' }, stop: text
});
const assessment = object({
  pilot, uncertainty: text, caseStudy: text, ontology: text, synthesis: text,
  finance: array(option), recommendation: text
});
export const researchSchema = object({
  searchLog: text, complete: { type: 'boolean' },
  candidates: array(object({
    id: text, title: text, buyer: text, problem: text, sources: array(source), screen,
    assessment: { anyOf: [assessment, { type: 'null' }] }
  }))
});
export const reviewSchema = object({
  inputRevision: text, result: { type: 'string', enum: ['pass', 'changes'] },
  checks: text, findings: array(text)
});
