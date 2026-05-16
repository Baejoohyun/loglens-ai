import React, { useMemo, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, Clock, Cpu, GitPullRequestArrow, Layers, Radio, Search, Shield, Terminal, Zap, BarChart3, FileText, GitBranch, Flame, Eye, TrendingUp, Server, Database, Globe } from 'lucide-react';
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

const levelColors = { fatal: '#ff3b3b', error: '#ff6b6b', warn: '#fbbf24', info: '#34d399' };
const levelBg = { fatal: 'rgba(255,59,59,0.12)', error: 'rgba(255,107,107,0.1)', warn: 'rgba(251,191,36,0.1)', info: 'rgba(52,211,153,0.08)' };

function classifyLog(text) {
  const t = text.toLowerCase();
  if (/crash|oom|kill|fatal|panic|loop/i.test(t)) return { type: 'crash', icon: Flame, color: '#ff3b3b' };
  if (/timeout|slow|latency|504|503/i.test(t)) return { type: 'performance', icon: Clock, color: '#fbbf24' };
  if (/connection|refused|dns|unreachable/i.test(t)) return { type: 'connectivity', icon: Globe, color: '#60a5fa' };
  if (/disk|space|inode|full/i.test(t)) return { type: 'resource', icon: Database, color: '#a78bfa' };
  if (/deploy|rollback|version/i.test(t)) return { type: 'deployment', icon: GitBranch, color: '#38bdf8' };
  return { type: 'unknown', icon: Search, color: '#94a3b8' };
}

function parseTimeline(text) {
  return text.split('\n').filter(l => l.trim()).map(line => {
    const tsMatch = line.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/);
    let level = 'info';
    if (/FATAL|EMERG|CRIT/i.test(line)) level = 'fatal';
    else if (/ERROR/i.test(line)) level = 'error';
    else if (/WARN/i.test(line)) level = 'warn';
    const svcMatch = line.match(/\[(\w[\w-]*)\]/);
    return {
      timestamp: tsMatch?.[1] || '—',
      event: line.substring(0, 140).trim(),
      level,
      service: svcMatch?.[1] || 'unknown',
    };
  });
}

function PulseRing({ color }) {
  return (
    <span className="pulse-ring" style={{ '--ring-color': color }}>
      <span className="pulse-dot" style={{ background: color }} />
    </span>
  );
}

function SeverityGauge({ value, max = 100 }) {
  const pct = Math.min(100, (value / max) * 100);
  const circumference = 2 * Math.PI * 54;
  const offset = circumference - (pct / 100) * circumference;
  const color = pct > 70 ? '#ff3b3b' : pct > 40 ? '#fbbf24' : '#34d399';

  return (
    <div className="gauge-container">
      <svg viewBox="0 0 120 120" className="gauge-svg">
        <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
        <circle cx="60" cy="60" r="54" fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circumference} strokeDashoffset={offset}
          strokeLinecap="round" transform="rotate(-90 60 60)"
          style={{ transition: 'stroke-dashoffset 1s ease' }} />
      </svg>
      <div className="gauge-label">
        <span className="gauge-value" style={{ color }}>{value}</span>
        <span className="gauge-sub">/ {max}</span>
      </div>
    </div>
  );
}

function LogLine({ entry, index }) {
  const color = levelColors[entry.level];
  const bg = levelBg[entry.level];
  return (
    <div className="log-line" style={{ '--delay': `${index * 40}ms`, borderLeftColor: color, background: bg }}>
      <span className="log-ts">{entry.timestamp.replace('T', ' ').replace('Z', '')}</span>
      <span className="log-level" style={{ color }}>{entry.level.toUpperCase()}</span>
      <span className="log-svc">[{entry.service}]</span>
      <span className="log-msg">{entry.event.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\s+(FATAL|ERROR|WARN|INFO)\s+\[\w[\w-]*\]\s*/, '')}</span>
    </div>
  );
}

function App() {
  const [logInput, setLogInput] = useState(sampleLog);
  const [analyzing, setAnalyzing] = useState(false);
  const [showResults, setShowResults] = useState(false);

  const classification = useMemo(() => classifyLog(logInput), [logInput]);
  const timeline = useMemo(() => parseTimeline(logInput), [logInput]);
  const severity = useMemo(() => {
    const fatal = timeline.filter(t => t.level === 'fatal').length;
    const error = timeline.filter(t => t.level === 'error').length;
    const warn = timeline.filter(t => t.level === 'warn').length;
    return Math.min(100, fatal * 30 + error * 15 + warn * 5 + 10);
  }, [timeline]);

  const services = useMemo(() => [...new Set(timeline.map(t => t.service))], [timeline]);
  const levelCounts = useMemo(() => ({
    fatal: timeline.filter(t => t.level === 'fatal').length,
    error: timeline.filter(t => t.level === 'error').length,
    warn: timeline.filter(t => t.level === 'warn').length,
    info: timeline.filter(t => t.level === 'info').length,
  }), [timeline]);

  const handleAnalyze = () => {
    setAnalyzing(true);
    setShowResults(false);
    setTimeout(() => { setAnalyzing(false); setShowResults(true); }, 1800);
  };

  const ClassIcon = classification.icon;

  return (
    <div className="app">
      {/* ── Navbar ── */}
      <nav className="navbar">
        <div className="nav-brand">
          <div className="nav-logo"><Search size={16} /></div>
          <span>LogLens AI</span>
        </div>
        <div className="nav-links">
          <a href="#analyzer">Analyzer</a>
          <a href="#timeline">Timeline</a>
          <a href="https://github.com/itsrealjiwon/loglens-ai" target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="hero">
        <div className="hero-bg">
          <div className="grid-overlay" />
          <div className="glow glow-1" />
          <div className="glow glow-2" />
        </div>
        <div className="hero-content">
          <div className="hero-badge">
            <Radio size={12} /> <span>Incident Reconstruction Engine</span>
          </div>
          <h1>
            <span className="hero-line">Raw logs in.</span>
            <span className="hero-line accent">Structured incidents out.</span>
          </h1>
          <p className="hero-desc">
            LogLens AI parses multi-service logs, reconstructs incident timelines, classifies error patterns, and generates root cause hypotheses — ready for postmortem.
          </p>
          <div className="hero-stats">
            <div className="hero-stat">
              <span className="hero-stat-num">7</span>
              <span className="hero-stat-label">Error Types</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-num">4</span>
              <span className="hero-stat-label">Fixtures</span>
            </div>
            <div className="hero-stat">
              <span className="hero-stat-num">AI</span>
              <span className="hero-stat-label">Powered</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Analyzer ── */}
      <section className="analyzer" id="analyzer">
        <div className="section-header">
          <div className="section-badge"><Layers size={14} /></div>
          <div>
            <h2>Log Analyzer</h2>
            <p>Paste raw service logs → get structured incident report</p>
          </div>
        </div>

        <div className="analyzer-grid">
          <div className="input-panel">
            <div className="panel-header">
              <Terminal size={14} />
              <span>Input: Service Logs</span>
              <button className="analyze-btn" onClick={handleAnalyze} disabled={analyzing}>
                {analyzing ? <><Activity size={14} className="spin" /> Analyzing...</> : <><Zap size={14} /> Analyze</>}
              </button>
            </div>
            <textarea
              value={logInput}
              onChange={(e) => { setLogInput(e.target.value); setShowResults(false); }}
              placeholder="Paste nginx, kubernetes, postgres, or application logs here..."
            />
          </div>

          {showResults && (
            <div className="results-panel fade-in">
              {/* Summary Cards */}
              <div className="summary-row">
                <div className="summary-card severity-card">
                  <div className="summary-icon"><Flame size={18} /></div>
                  <div>
                    <span className="summary-label">Severity</span>
                    <span className="summary-value" style={{ color: severity > 70 ? '#ff3b3b' : severity > 40 ? '#fbbf24' : '#34d399' }}>
                      {severity > 70 ? 'CRITICAL' : severity > 40 ? 'HIGH' : 'MEDIUM'}
                    </span>
                  </div>
                </div>
                <div className="summary-card">
                  <div className="summary-icon" style={{ color: classification.color }}><ClassIcon size={18} /></div>
                  <div>
                    <span className="summary-label">Classification</span>
                    <span className="summary-value">{classification.type}</span>
                  </div>
                </div>
                <div className="summary-card">
                  <div className="summary-icon"><Server size={18} /></div>
                  <div>
                    <span className="summary-label">Services</span>
                    <span className="summary-value">{services.length}</span>
                  </div>
                </div>
                <div className="summary-card">
                  <div className="summary-icon"><BarChart3 size={18} /></div>
                  <div>
                    <span className="summary-label">Events</span>
                    <span className="summary-value">{timeline.length}</span>
                  </div>
                </div>
              </div>

              {/* Level Distribution */}
              <div className="distribution">
                <div className="dist-bar">
                  {Object.entries(levelCounts).map(([level, count]) => count > 0 && (
                    <div key={level} className="dist-segment"
                      style={{ flex: count, background: levelColors[level] }}
                      title={`${level}: ${count}`} />
                  ))}
                </div>
                <div className="dist-labels">
                  {Object.entries(levelCounts).map(([level, count]) => count > 0 && (
                    <span key={level} className="dist-label">
                      <span className="dist-dot" style={{ background: levelColors[level] }} />
                      {level} ({count})
                    </span>
                  ))}
                </div>
              </div>

              {/* Severity Gauge */}
              <div className="gauge-row">
                <SeverityGauge value={severity} />
                <div className="gauge-info">
                  <h3>Confidence Score</h3>
                  <p>Estimated from error density, severity distribution, and service impact radius.</p>
                  <div className="gauge-services">
                    {services.map(s => <span key={s} className="svc-tag">{s}</span>)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Timeline ── */}
      {showResults && (
        <section className="timeline-section fade-in" id="timeline">
          <div className="section-header">
            <div className="section-badge"><Activity size={14} /></div>
            <div>
              <h2>Reconstructed Timeline</h2>
              <p>{timeline.length} events across {services.length} services</p>
            </div>
          </div>

          <div className="timeline-track">
            {timeline.map((entry, i) => (
              <LogLine key={i} entry={entry} index={i} />
            ))}
          </div>

          {/* Actions */}
          <div className="actions-row">
            <div className="action-card">
              <Shield size={20} />
              <h4>Root Cause</h4>
              <p>{classification.type === 'crash' ? 'Process termination pattern — check resource limits and memory allocation' : classification.type === 'performance' ? 'Latency degradation — check external dependencies and database queries' : 'Error pattern detected — review timeline for cascade sequence'}</p>
            </div>
            <div className="action-card">
              <Zap size={20} />
              <h4>Mitigation</h4>
              <p>{classification.type === 'crash' ? 'Increase resource limits, rollback to stable image, enable heap snapshots' : classification.type === 'performance' ? 'Identify slow queries, check upstream health, scale instances' : 'Review recent changes, verify connectivity, check monitoring dashboards'}</p>
            </div>
            <div className="action-card">
              <TrendingUp size={20} />
              <h4>Prevention</h4>
              <p>{classification.type === 'crash' ? 'Add memory alerts at 80%, profile heap in staging, implement graceful shutdown' : classification.type === 'performance' ? 'Add APM tracing, set latency alerts, implement request timeout budgets' : 'Improve structured logging, add correlation IDs, create runbooks'}</p>
            </div>
          </div>
        </section>
      )}

      {/* ── Console ── */}
      <section className="console-section">
        <div className="console-header">
          <Terminal size={16} />
          <span>Quick Start</span>
        </div>
        <div className="console-body">
          {commands.map(cmd => (
            <div key={cmd} className="console-line">
              <span className="prompt">$</span>
              <code>{cmd}</code>
            </div>
          ))}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="footer">
        <div className="footer-left">
          <Search size={16} />
          <span>LogLens AI</span>
        </div>
        <div className="footer-right">
          <span><CheckCircle2 size={14} /> OpenAI-compatible AI mode</span>
          <span><Zap size={14} /> MiMo long-context optimized</span>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
