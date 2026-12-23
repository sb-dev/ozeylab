export type Card = {
  id: string, title: string, buyer: string, user: string, niche: string, workflow: string, outcome: string,
  problem: string, experiment: string, uncertainty: string,
  sources: { publisher: string, title: string, url: string, published: string, locator: string, claim: string, limit: string }[]
};

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function report(source: Card['sources'][number]) {
  const url = new URL(source.url);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Reports need public HTTPS links.');
  return `<section>
    <h4><a href="${escapeHtml(url.href)}">${escapeHtml(source.title)}</a></h4>
    <p class="byline">${escapeHtml(source.publisher)} · ${escapeHtml(source.published)} · ${escapeHtml(source.locator)}</p>
    <p>${escapeHtml(source.claim)}</p>
    <p class="scope"><strong>Scope</strong> ${escapeHtml(source.limit)}</p>
  </section>`;
}

function opportunity(card: Card, index: number) {
  return `<article id="${escapeHtml(card.id)}">
    <div>
      <span class="label">Hypothesis / ${String(index + 1).padStart(2, '0')}</span>
      <h2>${escapeHtml(card.title)}</h2>
      <p>${escapeHtml(card.problem)}</p>
      <dl>
        <dt>Potential buyer</dt><dd>${escapeHtml(card.buyer)} · ${escapeHtml(card.niche)}</dd>
        <dt>Who does the work</dt><dd>${escapeHtml(card.user)} · ${escapeHtml(card.workflow)}</dd>
        <dt>Proposed outcome</dt><dd>${escapeHtml(card.outcome)}</dd>
        <dt>Open question</dt><dd>${escapeHtml(card.uncertainty)}</dd>
        <dt>Proposed test</dt><dd>${escapeHtml(card.experiment)}</dd>
      </dl>
    </div>
    <aside><h3 class="label">Reported evidence</h3>${card.sources.map(report).join('\n')}</aside>
  </article>`;
}

export function catalogueHtml(month: string, cards: Card[]): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Expected a month in YYYY-MM format.');
  const date = new Date(month + '-01').toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Opportunity catalogue · ${date} · OzeyLab</title>
<style>
body{background:#faf9f4;color:#183931;margin:0 auto;max-width:68rem;padding:0 5vw 4rem;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
header{display:flex;align-items:center;justify-content:space-between;padding:1.3rem 0;border-bottom:1px solid}
b{font-size:1.35rem;letter-spacing:-.05em}b:before{content:"";display:inline-block;width:.6em;height:.6em;border:.2em solid;border-radius:50%;box-shadow:.3em 0 #e27142;vertical-align:-.1em;margin-right:.65em}
time,.label{font:600 .78rem/1.4 monospace;text-transform:uppercase;letter-spacing:.08em}
h1,h2{font:normal clamp(2.5rem,6.6vw,5.25rem)/1.05 Georgia,serif;letter-spacing:-.04em;text-wrap:balance}
h1{margin:.75em 0 .25em}h2{font-size:clamp(2rem,4vw,3rem);margin:.35em 0}
article{display:grid;gap:2rem;border-top:2px solid;padding:2rem 0;margin-top:1.5rem}
span.label{color:#a63d1c}dl,p,h3{margin:0}dt{font-weight:650;margin-top:1em}dd{margin:0}
aside{background:#e8eee8;padding:1.5rem;align-self:start}section+section{border-top:1px solid #bbc9c1;margin-top:1.4rem}
h4{font-size:1.12rem;line-height:1.35;margin:1.2rem 0 .45rem}a{color:#085a48;text-underline-offset:.18em}a:hover{color:#993716}
.byline,.scope{font-size:.9rem;color:#425950}.scope{margin-top:.65rem}.byline{margin-bottom:1rem}
@media(min-width:50rem){article{grid-template-columns:1.25fr 1fr;gap:5%;padding:2.5rem 0;margin-top:2.5rem}}
</style></head>
<body>
<header><b>OzeyLab</b><time datetime="${month}">${date}</time></header>
<main><h1>Opportunity catalogue</h1>
${cards.length ? `<p>What might buyers pay to solve? Each idea needs a test with potential customers.</p>
${cards.map(opportunity).join('\n')}` : '<p>No opportunities to show for this month.</p>'}
</main></body></html>\n`;
}
