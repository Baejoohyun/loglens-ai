# LogLens AI

LogLens AI is a log analysis and incident reconstruction tool that transforms raw service logs into structured incident reports. It parses timestamps, error levels, service names, and error patterns to produce timelines, root cause hypotheses, impact assessments, and mitigation plans.

The tool addresses a real ops problem: when an incident happens, engineers often have dozens of log lines from multiple services but no clear picture of what failed first, why it failed, and what to do next. LogLens AI organizes that noise into a structured report that can be attached to a postmortem or shared with the on-call team.

## Dashboard Preview

![LogLens AI Dashboard](proof/dashboard.png)

## Quick Links (no install needed)

- [Live Dashboard](docs/index.html) — open `docs/index.html` in any browser
- [Sample Output: Crash Loop](examples/crash-loop.output.json)
- [Sample Output: Latency Spike](examples/latency-spike.output.json)
- [Sample Output: Disk Pressure](examples/disk-pressure.output.json)
- [Sample Output: Bad Deploy](examples/bad-deploy.output.json)

## What it generates

- incident timeline with timestamps and severity levels
- error classification (crash, performance, connectivity, resource exhaustion, config drift, security)
- root cause hypothesis
- impact radius assessment
- affected services list
- suggested investigation commands
- immediate mitigation steps
- long-term prevention recommendations
- postmortem-ready summary

## Workflow

1. Paste raw service logs (nginx, kubernetes, postgres, application logs).
2. LogLens AI extracts timestamps, error levels, and service names.
3. It reconstructs the incident timeline in chronological order.
4. It classifies the error type and estimates severity.
5. It generates root cause hypothesis, mitigation steps, and investigation commands.

## Demo commands

```bash
npm install
npm run build
npm test
npm run analyze
```

Try the included fixtures:

```bash
node scripts/loglens.mjs fixtures/crash-loop.txt
node scripts/loglens.mjs fixtures/latency-spike.txt
node scripts/loglens.mjs fixtures/disk-pressure.txt
node scripts/loglens.mjs fixtures/bad-deploy.txt
```

## AI mode

The analyzer includes an OpenAI-compatible mode for model-backed incident analysis. It works with any compatible endpoint, including a local MiMo proxy.

```bash
OPENAI_BASE_URL=http://127.0.0.1:19911/v1 \
OPENAI_API_KEY=none \
OPENAI_MODEL=mimo-v2.5-pro \
npm run analyze:ai
```

If the AI request fails or environment variables are missing, the script falls back to the local deterministic analyzer so the demo remains reproducible.

## Examples

Generated sample outputs are stored in `examples/` so reviewers can inspect the expected JSON without running the project first.

- `examples/crash-loop.output.json` — Kubernetes OOM crash loop with gateway circuit breaker
- `examples/latency-spike.output.json` — Payment API intermittent timeouts
- `examples/disk-pressure.output.json` — PostgreSQL WAL failure from disk exhaustion
- `examples/bad-deploy.txt` — Broken deployment with automatic rollback

## Token usage

LogLens AI is designed for agent-driven incident analysis that benefits from large token budgets. Real production incidents generate long, noisy log streams: multi-service traces, interleaved timestamps, stack traces, configuration dumps, health check failures, and deployment metadata. Keeping the full log context in one reasoning pass produces better root cause hypotheses and more accurate timelines than splitting logs into chunks.

The project uses more tokens when analyzing multi-service cascading failures, correlating timestamps across distributed systems, comparing pre-incident and post-incident log patterns, and generating detailed postmortem summaries. MiMo-style long-context workflows are especially useful here because the model can hold the entire incident log, timeline reconstruction, service dependency map, and mitigation planning in a single reasoning loop without losing early signals.

## Proof

![Git Log](proof/git-log.png)
![Terminal Test + Build](proof/terminal.png)

## Status

Prototype for log analysis workflow validation. The current version includes a React dashboard with live timeline visualization, deterministic fixture analyzer, OpenAI-compatible AI mode, sample outputs, and validation tests.
