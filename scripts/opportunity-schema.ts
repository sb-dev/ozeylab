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
export const researchSchema = object({
  searchLog: text, complete: { type: 'boolean' },
  opportunities: array(object({
    id: text, title: text, buyer: text, problem: text, experiment: text, uncertainty: text,
    sources: array(source), caseStudy: text, ontology: text, synthesis: text,
    finance: array(option), recommendation: text
  }))
});
export const reviewSchema = object({
  inputRevision: text, result: { type: 'string', enum: ['pass', 'changes'] },
  checks: text, findings: array(text)
});
