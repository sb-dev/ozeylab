# Automation

Validation runs on pushes, pull requests and explicit dispatch. It needs no secrets.
Maintenance checks review dates weekly and source changes on the default branch.
Explicit dispatch can select a project and one supported process.

## Enable the maintenance runner

1. Install a chosen coding-agent CLI in maintain.yml before the runner step.
2. Give it the provider credential environment variable it expects.
3. Set automation.json runner.executable and runner.args. The adapter passes a complete prompt on stdin and runs from the checkout root without a shell.
4. Record the actual configured model and effort. Set enabled=true after a bounded fixture run succeeds.

The runner must finish with nonzero exit status on failure. It must honour AGENTS.md,
project scope and the prompt's no-commit/no-push contract. Provider-specific pricing
and budget enforcement belong to that runner. Unknown cash budgets do not authorise spend.
The parent enforces a time limit and project count. It does not impose a financial
limit inside an arbitrary third-party agent.

A configured run preserves its input revision, runner/model configuration, logs and
checks. It rejects changed Git history and edits outside the queued projects/index.
Candidate changes are exported as a patch artifact. Apply it to a branch, review and
merge under repository policy. No automated merge or pull-request posting occurs.
A successful run is not accepted project state. Failed runs leave evidence and the
accepted branch unchanged. Do not upload credentials in agent logs.

Read-only review must use a separate reviewer or analysis pass. If unavailable,
leave semantic review incomplete; never convert structural checks into review approval.
The wrapper is a trusted-runner adapter, not a security sandbox. Use an isolated CI
job with minimal credentials. It checks scope after execution and never publishes it.

Local mutation commands use a repository lock. CI maintenance has serial concurrency.
Only projects/**/sources/** triggers source-change runs. Monthly source versions
already incorporated in the same proposal do not queue another paid refresh.
Partial refreshes remain due. Advance review.nextDate only after a complete refresh.
Queue items beyond maxProjectsPerRun remain due for the next run.

Default state: disabled agent execution; queue generation works without credentials.
The shipped workflows have not run on GitHub until this repository is uploaded.

## Monthly opportunities

[Monthly opportunities](../.github/workflows/opportunities.yml) is separate from
the maintenance runner. It runs on the first of each month at 06:23 UTC and
covers the previous UTC calendar month. Manual dispatch uses the same window.
Both workflows share the maintenance concurrency group.

### Enable

1. Set the Actions secret `OPENAI_API_KEY` for a project with access to
   `gpt-6.3-astra` and live web search. Set provider spending controls first.
   Research and review each use high reasoning effort. A run can use two
   paid Codex sessions with multiple search requests.
2. Allow the repository's `GITHUB_TOKEN` to create pull requests in Settings →
   Actions → General. The workflow never approves or merges a PR.
3. After merge, start **Monthly opportunities** from Actions on the default
   branch, or wait for the schedule. Leave `automation.json` unchanged.

### How it works

- **Research.** A read-only Codex job searches the original publishers in
  [the source list](../scripts/opportunities.ts) and follows the
  [research process](../processes/monthly-opportunities.md). It proposes up to
  two cases. Each needs a dated consultancy report from that month and separate
  evidence from another organisation. The public workflow excludes BCG material.
  A report provides context. It cannot establish demand for the proposed offer.
- **Review.** Node checks dates, URLs, source IDs, citations, eligible records and
  option coverage. It computes the financial scenarios. A second read-only
  Codex job [checks the original sources and challenges the comparison](../processes/review-opportunities.md).
  The review must pass with no findings for the exact input hash. This review
  assesses source meaning. The script cannot verify what a website says.
- **Proposal.** A clean job without a model key reconstructs the reviewed input,
  creates or revises project records, registers original source notes, writes
  the reviewed assessments and regenerates the portfolio index. It runs
  `npm run check` before pushing a new `research/YYYY-MM` branch and opening
  a draft PR. Only this job has repository write permission.

The public repository, run logs, artefacts and draft PRs can be read by others.
Use public evidence only. Do not copy restricted reports or include confidential
buyer information. A change to a monthly case uses the stable project ID and
preserves the previous assessment. Only active, unselected monthly assessments
with the same buyer and problem can be refreshed. Manual projects and selections
remain untouched. Work requiring other financial profiles stays outside this run.

### Review and publication

Open the `opportunities-YYYY-MM` artefact for the search log, review, patch and
standalone catalogue. Check the original links, dated claims, assumptions,
proposed buyer test and costs. On merge, `catalogue/index.html` and
`catalogue/opportunities.json` contain the latest accepted edition. Serve only
that directory or read its JSON from the website build. No hosting or deployment
is configured. Older editions remain in Git. The project records retain the cases.

An empty reviewed search keeps the previous edition and its date. A failed
review produces no proposal. Inspect the findings and rerun after fixing the
cause. An existing edition or open PR skips the paid calls. If the branch exists
without a PR, inspect it and open its PR directly. The job never replaces an
existing branch. If the base changed before the push, rerun against the new base.

For offline checks run `node --test tests/opportunities.test.ts`. Synthetic
fixtures exercise the handover, source history, review gate and catalogue. They
cannot verify the live model, repository settings, search or buyer demand.
