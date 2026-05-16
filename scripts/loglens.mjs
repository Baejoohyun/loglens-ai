import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/loglens.mjs <logfile.txt>');
  process.exit(1);
}

const input = fs.readFileSync(file, 'utf8');
const useAi = process.env.LOGLENS_AI === '1' || process.argv.includes('--ai');

const schemaHint = `Return only valid JSON with this shape:
{
  "incidentId": "LL-YYYYMMDD-shortid",
  "title": "short incident title",
  "severity": "low|medium|high|critical",
  "confidence": 0-100,
  "summary": "plain English summary of what happened",
  "timeline": [
    { "timestamp": "ISO or relative time", "event": "what happened", "level": "info|warn|error|fatal" }
  ],
  "errorClassification": "crash|performance|connectivity|data-corruption|resource-exhaustion|config-drift|security",
  "rootCauseHypothesis": "most likely root cause",
  "impactRadius": "what services/users are affected",
  "affectedServices": ["service names or components"],
  "suggestedInvestigation": ["commands or checks to run"],
  "mitigationSteps": ["immediate actions to take"],
  "preventionRecommendations": ["long-term fixes"],
  "postmortemSummary": "ready-to-share incident summary"
}`;

function classifyErrors(text) {
  const signals = {
    crash: /crash|segfault|sigkill|sigsegv|oom|out of memory|fatal|panic|core dumped/i,
    performance: /latency|slow|timeout|504|503|degraded|p99|p95|response time/i,
    connectivity: /connection refused|econnrefused|econnreset|dns|resolve|unreachable|network/i,
    'data-corruption': /corrupt|checksum|integrity|data loss|inconsist|mismatch|stale/i,
    'resource-exhaustion': /disk full|no space|fd limit|too many open|ulimit|memory pressure|swap/i,
    'config-drift': /config|misconfig|drift|changed|rollback|deploy|version mismatch/i,
    security: /unauthorized|forbidden|breach|injection|xss|csrf|exploit|vulnerability/i,
  };

  for (const [type, regex] of Object.entries(signals)) {
    if (regex.test(text)) return type;
  }
  return 'unknown';
}

function extractTimeline(text) {
  const lines = text.split('\n').filter(l => l.trim());
  const timeline = [];
  const tsRegex = /(\d{4}[-/]\d{2}[-/]\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/;
  const tsAltRegex = /(\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})/;
  const levelRegex = /\b(FATAL|ERROR|WARN(?:ING)?|INFO|DEBUG|CRIT(?:ICAL)?|EMERG|ALERT)\b/i;

  for (const line of lines) {
    const tsMatch = line.match(tsRegex) || line.match(tsAltRegex);
    const levelMatch = line.match(levelRegex);
    if (tsMatch || levelMatch) {
      let level = 'info';
      if (levelMatch) {
        const l = levelMatch[1].toUpperCase();
        if (['FATAL', 'EMERG', 'ALERT', 'CRIT', 'CRITICAL'].includes(l)) level = 'fatal';
        else if (['ERROR'].includes(l)) level = 'error';
        else if (['WARN', 'WARNING'].includes(l)) level = 'warn';
      } else if (/crash|fatal|panic|segfault|oom/i.test(line)) {
        level = 'fatal';
      } else if (/error|fail|refused|denied/i.test(line)) {
        level = 'error';
      } else if (/warn|degrad|slow|timeout/i.test(line)) {
        level = 'warn';
      }

      timeline.push({
        timestamp: tsMatch ? tsMatch[1] : 'unknown',
        event: line.substring(0, 200).trim(),
        level
      });
    }
  }
  return timeline;
}

function extractServices(text) {
  const services = new Set();
  const patterns = [
    /\b(api|gateway|proxy|worker|scheduler|cron|database|db|redis|cache|queue|cdn|load[\s-]?balancer)\b/gi,
    /\b(nginx|apache|postgres|mysql|redis|mongo|elasticsearch|kafka|rabbitmq|docker|k8s|kubernetes)\b/gi,
    /\b(service[\s-]?\w+|pod[\s-]?\w+|container[\s-]?\w+)\b/gi,
    /\[(\w+(?:[-_]\w+)*)\]/g,
  ];
  for (const pat of patterns) {
    let m;
    while ((m = pat.exec(text))) services.add(m[1].toLowerCase());
  }
  return [...services];
}

function inferLocalTimeline(text) {
  const classification = classifyErrors(text);
  const timeline = extractTimeline(text);
  const services = extractServices(text);

  const hasCrash = /crash|restart|sigkill|oom|panic|core dump/i.test(text);
  const hasSlow = /timeout|slow|latency|504|503|degraded/i.test(text);
  const hasDisk = /disk|space|inode|full|no space/i.test(text);
  const hasConn = /connection|econnrefused|dns|resolve|unreachable/i.test(text);
  const hasOOM = /oom|out of memory|memory pressure|heap|gc/i.test(text);
  const hasDeploy = /deploy|release|rollout|rollback|version/i.test(text);
  const hasLoop = /restart|crash loop|backoff|restart count|crashloopbackoff/i.test(text);

  if (hasLoop || hasCrash) {
    return makeTimeline({
      title: hasOOM ? 'Service crash loop due to memory exhaustion' : 'Service crash loop detected',
      severity: 'critical',
      confidence: 91,
      summary: hasOOM
        ? 'A service is repeatedly crashing because it exceeds its memory limit, triggering OOM kills and Kubernetes restart loops.'
        : 'A service is entering a crash-restart cycle. Each restart fails quickly, consuming CPU and delaying traffic recovery.',
      rootCauseHypothesis: hasOOM
        ? 'Memory leak or unbounded allocation causes the process to exceed container limits. The OOM killer terminates it, and the restart policy creates a loop.'
        : 'An unhandled exception or missing dependency causes the process to exit immediately after startup. Backoff delays accumulate.',
      impactRadius: 'All requests to the affected service fail. Downstream services that depend on it may experience timeouts or fallback behavior.',
      mitigationSteps: hasOOM
        ? ['Increase memory limit temporarily', 'Roll back to the last stable image', 'Disable background jobs that consume memory', 'Enable heap snapshots for post-mortem']
        : ['Check recent deployment changes', 'Verify environment variables and secrets', 'Test the health endpoint manually', 'Roll back to previous version if needed'],
      preventionRecommendations: hasOOM
        ? ['Add memory usage alerts at 80% threshold', 'Profile heap allocations in staging', 'Set resource requests equal to limits', 'Implement graceful shutdown handlers']
        : ['Add readiness probes with proper initial delay', 'Log the actual exit code and stack trace', 'Implement circuit breaker for external dependencies', 'Add integration tests for startup sequence'],
    }, classification, timeline, services);
  }

  if (hasDisk) {
    return makeTimeline({
      title: 'Disk pressure causes service degradation',
      severity: 'high',
      confidence: 87,
      summary: 'Disk space or inodes are exhausted, causing write failures, log loss, and potential service crashes.',
      rootCauseHypothesis: 'Log rotation is misconfigured or a runaway process is writing large volumes. Temporary files are not cleaned up.',
      impactRadius: 'Any service that writes logs, temp files, or database WAL entries may fail. Read-only operations may continue.',
      mitigationSteps: ['Identify largest files with du -sh /var/log/*', 'Clear old logs and temp files', 'Expand disk or attach additional volume', 'Restart affected services after cleanup'],
      preventionRecommendations: ['Configure logrotate with size limits', 'Add disk usage alerts at 70% and 90%', 'Use tmpfs for ephemeral files', 'Implement log shipping to external storage'],
    }, classification, timeline, services);
  }

  if (hasConn) {
    return makeTimeline({
      title: 'Connectivity failure between services',
      severity: 'high',
      confidence: 84,
      summary: 'Services cannot reach each other due to network issues, DNS failures, or upstream service outages.',
      rootCauseHypothesis: hasDeploy
        ? 'A recent deployment changed service endpoints or port bindings without updating downstream consumers.'
        : 'DNS resolution is failing or the upstream service is down. Network policies may be blocking traffic.',
      impactRadius: 'Service-to-service communication is broken. API requests that require multiple services will fail or timeout.',
      mitigationSteps: ['Check DNS resolution from affected pods', 'Verify upstream service health', 'Test network connectivity with curl/nc', 'Check network policies and firewall rules'],
      preventionRecommendations: ['Use service mesh for resilient connections', 'Add retry with exponential backoff', 'Implement health-check-based load balancing', 'Monitor inter-service latency'],
    }, classification, timeline, services);
  }

  if (hasSlow) {
    return makeTimeline({
      title: 'Service performance degradation detected',
      severity: 'medium',
      confidence: 78,
      summary: 'Response times are elevated. Users may experience slow page loads or API timeouts.',
      rootCauseHypothesis: 'Database queries are slow due to missing indexes or lock contention. External API dependencies are responding slowly.',
      impactRadius: 'All users experience degraded response times. P99 latency exceeds SLA thresholds.',
      mitigationSteps: ['Identify slow queries in database logs', 'Check external dependency health', 'Scale up instances if CPU-bound', 'Enable query caching'],
      preventionRecommendations: ['Add APM tracing for all endpoints', 'Set up latency alerts at P95/P99', 'Implement request timeout budgets', 'Add database query analysis to CI'],
    }, classification, timeline, services);
  }

  // Generic fallback
  return makeTimeline({
    title: 'Incident detected from log analysis',
    severity: 'medium',
    confidence: 65,
    summary: 'The logs contain error patterns that suggest an incident. The exact root cause needs further investigation.',
    rootCauseHypothesis: 'Multiple error signals detected but no single dominant pattern. Likely a combination of factors.',
    impactRadius: 'Impact scope needs to be determined from service-level metrics.',
    mitigationSteps: ['Review the timeline for error clusters', 'Check recent deployments or config changes', 'Correlate with monitoring dashboards', 'Escalate if user-facing impact is confirmed'],
    preventionRecommendations: ['Improve structured logging', 'Add correlation IDs across services', 'Set up log-based alerting rules', 'Create runbooks for common patterns'],
  }, classification, timeline, services);
}

function makeTimeline(base, classification, timeline, services) {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return {
    incidentId: `LL-${date}-0427`,
    title: base.title,
    severity: base.severity,
    confidence: base.confidence,
    summary: base.summary,
    timeline: timeline.length > 0 ? timeline : [
      { timestamp: 'unknown', event: 'Log entries could not be parsed into timeline', level: 'info' }
    ],
    errorClassification: classification,
    rootCauseHypothesis: base.rootCauseHypothesis,
    impactRadius: base.impactRadius,
    affectedServices: services.length > 0 ? services : ['unknown'],
    suggestedInvestigation: [
      'grep -r "error|fatal|panic" /var/log/ --include="*.log" | tail -50',
      'journalctl -u <service> --since "1 hour ago" --priority=err',
      'kubectl logs <pod> --previous --tail=100',
      'dmesg | grep -i "oom\\|kill\\|error" | tail -20',
    ],
    mitigationSteps: base.mitigationSteps,
    preventionRecommendations: base.preventionRecommendations,
    postmortemSummary: `Incident: ${base.title}. ${base.summary} Root cause: ${base.rootCauseHypothesis} Impact: ${base.impactRadius}`
  };
}

async function callOpenAiCompatible(text) {
  const baseUrl = (process.env.OPENAI_BASE_URL || '').replace(/\/$/, '');
  const apiKey = process.env.OPENAI_API_KEY || 'none';
  const model = process.env.OPENAI_MODEL || 'mimo-v2.5-pro';
  if (!baseUrl) throw new Error('OPENAI_BASE_URL is required for AI mode');

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: `You are LogLens AI, a log analysis and incident reconstruction assistant. ${schemaHint}` },
        { role: 'user', content: `Analyze these service logs and produce a structured incident report.\n\n${text}` }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`AI request failed: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';
  const jsonText = content.match(/\{[\s\S]*\}/)?.[0] || content;
  return JSON.parse(jsonText);
}

try {
  const report = useAi ? await callOpenAiCompatible(input) : inferLocalTimeline(input);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(`[loglens] AI mode failed, using local analyzer: ${error.message}`);
  console.log(JSON.stringify(inferLocalTimeline(input), null, 2));
}
