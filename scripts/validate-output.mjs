import { spawnSync } from 'node:child_process';

const fixtures = [
  'fixtures/crash-loop.txt',
  'fixtures/latency-spike.txt',
  'fixtures/disk-pressure.txt',
  'fixtures/bad-deploy.txt',
];

const required = [
  'incidentId',
  'title',
  'severity',
  'summary',
  'timeline',
  'errorClassification',
  'rootCauseHypothesis',
  'impactRadius',
  'affectedServices',
  'suggestedInvestigation',
  'mitigationSteps',
  'preventionRecommendations',
  'postmortemSummary',
];

const validSeverities = ['low', 'medium', 'high', 'critical'];
const validClassifications = ['crash', 'performance', 'connectivity', 'data-corruption', 'resource-exhaustion', 'config-drift', 'security', 'unknown'];

for (const fixture of fixtures) {
  const result = spawnSync(process.execPath, ['scripts/loglens.mjs', fixture], { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout);
    process.exit(result.status || 1);
  }

  const report = JSON.parse(result.stdout);
  for (const key of required) {
    if (!report[key] || (Array.isArray(report[key]) && report[key].length === 0)) {
      throw new Error(`${fixture} is missing required field: ${key}`);
    }
  }

  if (!validSeverities.includes(report.severity)) {
    throw new Error(`${fixture} has invalid severity: ${report.severity}`);
  }

  if (!validClassifications.includes(report.errorClassification)) {
    throw new Error(`${fixture} has invalid errorClassification: ${report.errorClassification}`);
  }

  if (!Array.isArray(report.timeline) || report.timeline.length === 0) {
    throw new Error(`${fixture} has empty timeline`);
  }

  console.log(`ok ${fixture} -> ${report.severity} / ${report.errorClassification} / ${report.title}`);
}
