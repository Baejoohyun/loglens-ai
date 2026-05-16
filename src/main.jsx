import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertTriangle, CheckCircle2, Clock, Cpu, GitPullRequestArrow, Search, Shield, Terminal, Zap } from 'lucide-react';
import './styles.css';

const sampleLog = `2026-05-15T03:12:01Z INFO  [kubelet] Pod order-service-7b4f9c6d8 Started container
2026-05-15T03:12:03Z ERROR [order-service] FATAL ERROR: heap out of memory
2026-05-15T03:12:04Z FATAL [kubelet] OOMKilled container order-service
2026-05-15T03:12:05Z WARN  [kubelet] Back-off restarting failed container
2026-05-15T03:13:00Z ERROR [gateway] 503 Service Unavailable for /api/orders
2026-05-15T03:14:00Z WARN  [monitoring] Alert: CrashLoopBackOff restart count: 4`;

const commands = [
  'npm run analyze fixtures/crash-loop.txt',
  'LOGLENS_AI=1 npm run analyze:ai',
  'npm test',
];

const classificationIcons = {
  crash: Zap,
  performance: Clock,
  connectivity: Activity,
  'data-corruption': Shield,
  'resource-exhaustion': Cpu,
  'config-drift': GitPullRequestArrow,
  security: Shield,
  unknown: Search,
};

const levelColors = {
  fatal: '#dc2626',
  error: '#ef4444',
  warn: '#f59e0b',
  info: '#22c55e',
};

function classifyLog(text) {
  const t = text.toLowerCase();
  if (/crash|oom|kill|fatal|panic|loop/i.test(t)) return 'crash';
  if (/timeout|slow|latency|504|503/i.test(t)) return 'performance';
  if (/connection|refused|dns|unreachable/i.test(t)) return 'connectivity';
  if (/disk|space|inode|full/i.test(t)) return 'resource-exhaustion';
  if (/deploy|rollback|version/i.test(t)) return 'config-drift';
  return 'unknown';
}

function parseTimeline(text) {
  return text.split('\n').filter(l => l.trim()).map(line => {
    const tsMatch = line.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/);
    let level = 'info';
    if (/FATAL|EMERG|CRIT/i.test(line)) level = 'fatal';
    else if (/ERROR/i.test(line)) level = 'error';
    else if (/WARN/i.test(line)) level = 'warn';
    return { timestamp: tsMatch?.[1] || '—', event: line.substring(0, 120).trim(), level };
  });
}

function App() {
  const [logInput, setLogInput] = useState(sampleLog);
  const classification = useMemo(() => classifyLog(logInput), [logInput]);
  const timeline = useMemo(() => parseTimeline(logInput), [logInput]);
  const severity = useMemo(() => {
    if (timeline.some(t => t.level === 'fatal')) return 'critical';
    if (timeline.filter(t => t.level === 'error').length > 3) return 'high';
    if (timeline.some(t => t.level === 'error')) return 'medium';
    return 'low';
  }, [timeline]);

  const ClassIcon = classificationIcons[classification] || Search;
  const errorCount = timeline.filter(t => t.level === 'error' || t.level === 'fatal').length;
  const warnCount = timeline.filter(t => t.level === 'warn').length;

  return (
    <main>
      <section className="hero">
        <div className="mark"><Search size={22} /> LogLens AI</div>
        <div className="hero-grid">
          <div>
            <p className="kicker">Structured incident analysis for production logs</p>
            <h1>Paste raw logs. Reconstruct what happened.</h1>
          </div>
          <p className="intro">
            LogLens AI parses raw service logs, reconstructs incident timelines, classifies error types, identifies affected services, and generates root cause hypotheses plus mitigation steps.
          </p>
        </div>
      </section>

      <section className="lab">
        <div>
          <p className="kicker">Live log analyzer</p>
          <h2>Paste service logs. Get an incident report.</h2>
        </div>
        <textarea value={logInput} onChange={(e) => setLogInput(e.target.value)} aria-label="Service log input" />
      </section>

      <section className="board">
        <article className="incident-card">
          <div className="incident-top">
            <span className="severity"><AlertTriangle size={17} /> {severity}</span>
            <span className="classification"><ClassIcon size={15} /> {classification}</span>
          </div>
          <h2>Incident Analysis</h2>
          <div className="stats">
            <div className="stat"><span className="stat-num error">{errorCount}</span><span>errors</span></div>
            <div className="stat"><span className="stat-num warn">{warnCount}</span><span>warnings</span></div>
            <div className="stat"><span className="stat-num info">{timeline.length}</span><span>events</span></div>
          </div>
          <div className="meter"><span style={{ width: `${Math.min(100, errorCount * 15 + 30)}%` }} /></div>
          <small>Severity estimated from error density</small>
        </article>

        <section className="trail">
          <article style={{ '--delay': '0ms' }}>
            <Activity size={20} />
            <div>
              <h3>Classification</h3>
              <p>{classification.replace('-', ' ')}</p>
            </div>
          </article>
          <article style={{ '--delay': '90ms' }}>
            <Shield size={20} />
            <div>
              <h3>Impact Radius</h3>
              <p>{errorCount > 3 ? 'Multiple services affected — broad impact likely' : 'Localized to specific service'}</p>
            </div>
          </article>
          <article style={{ '--delay': '180ms' }}>
            <Cpu size={20} />
            <div>
              <h3>Root Cause Signal</h3>
              <p>{classification === 'crash' ? 'Process termination pattern detected — check resource limits' : classification === 'performance' ? 'Latency degradation pattern — check dependencies' : 'Error pattern needs further analysis'}</p>
            </div>
          </article>
          <article style={{ '--delay': '270ms' }}>
            <Terminal size={20} />
            <div>
              <h3>Investigation</h3>
              <p>grep -r "error|fatal" /var/log/ | tail -50</p>
            </div>
          </article>
        </section>
      </section>

      <section className="timeline-section">
        <p className="kicker">Reconstructed timeline</p>
        <div className="timeline">
          {timeline.slice(0, 20).map((entry, i) => (
            <div key={i} className="timeline-entry">
              <span className="timeline-dot" style={{ background: levelColors[entry.level] }} />
              <span className="timeline-time">{entry.timestamp.replace('T', ' ').replace('Z', '')}</span>
              <span className="timeline-level" style={{ color: levelColors[entry.level] }}>{entry.level.toUpperCase()}</span>
              <span className="timeline-event">{entry.event}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="console">
        <div className="console-head"><Terminal size={18} /> Suggested Commands</div>
        {commands.map((cmd) => <code key={cmd}>$ {cmd}</code>)}
      </section>

      <section className="review">
        <GitPullRequestArrow size={22} />
        <h3>Incident Handoff</h3>
        <p>Attach the incident report to your postmortem. Reviewers can see the timeline, root cause hypothesis, and mitigation plan before the retrospective.</p>
        <span><CheckCircle2 size={18} /> Ready for postmortem</span>
        <span><Zap size={18} /> OpenAI-compatible AI mode included</span>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
