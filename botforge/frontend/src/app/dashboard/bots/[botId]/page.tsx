'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import useSWR from 'swr';
import { useParams, useRouter } from 'next/navigation';
import {
  Play, Square, RefreshCw, Upload, Terminal, BarChart2, Settings,
  Key, Trash2, AlertTriangle, CheckCircle, Clock, Cpu, Database,
  ChevronLeft, GitBranch, Zap, Eye, EyeOff
} from 'lucide-react';
import { botsApi, logsApi, envApi, metricsApi, deploymentsApi } from '../../../lib/api';
import { formatDistanceToNow, format } from 'date-fns';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import Link from 'next/link';
import { clsx } from 'clsx';

type Tab = 'overview' | 'logs' | 'env' | 'metrics' | 'deployments' | 'settings';

const STATUS_CFG: Record<string, { label: string; dotClass: string; color: string }> = {
  running:   { label: 'Running',   dotClass: 'status-running',   color: 'text-green-400' },
  stopped:   { label: 'Stopped',   dotClass: 'status-stopped',   color: 'text-slate-400' },
  starting:  { label: 'Starting',  dotClass: 'status-starting',  color: 'text-yellow-400' },
  crashed:   { label: 'Crashed',   dotClass: 'status-crashed',   color: 'text-red-400' },
  error:     { label: 'Error',     dotClass: 'status-error',     color: 'text-red-400' },
  deploying: { label: 'Deploying', dotClass: 'status-deploying', color: 'text-blue-400' },
};

export default function BotDetailPage() {
  const { botId } = useParams<{ botId: string }>();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [actionLoading, setActionLoading] = useState('');
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const { data: bot, mutate: mutateBot, isLoading } = useSWR(
    `bot-${botId}`,
    () => botsApi.get(botId).then(r => r.data),
    { refreshInterval: 10000 }
  );

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleAction = async (action: string, fn: () => Promise<any>) => {
    setActionLoading(action);
    try {
      await fn();
      await mutateBot();
      showToast(`Bot ${action} initiated`);
    } catch (err: any) {
      showToast(err.response?.data?.error || `Failed to ${action} bot`, 'err');
    } finally {
      setActionLoading('');
    }
  };

  if (isLoading) return (
    <div className="p-8 flex justify-center">
      <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!bot) return <div className="p-8 text-slate-400">Bot not found</div>;

  const cfg = STATUS_CFG[bot.status] || STATUS_CFG.stopped;

  return (
    <div className="min-h-screen animate-fade-in">
      {/* Toast */}
      {toast && (
        <div className={clsx(
          'fixed top-4 right-4 z-50 px-4 py-3 rounded-lg border text-sm font-medium shadow-lg flex items-center gap-2 animate-slide-up',
          toast.type === 'ok'
            ? 'bg-green-950 border-green-800 text-green-300'
            : 'bg-red-950 border-red-800 text-red-300'
        )}>
          {toast.type === 'ok' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="px-8 pt-6 pb-0 border-b border-surface-3">
        <Link href="/dashboard" className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-300 mb-4 w-fit transition-colors">
          <ChevronLeft className="w-4 h-4" /> All bots
        </Link>

        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold">{bot.name}</h1>
              <div className={`flex items-center gap-2 text-sm ${cfg.color}`}>
                <span className={`status-dot ${cfg.dotClass}`} />
                {cfg.label}
              </div>
            </div>
            <div className="text-sm text-slate-500 mt-1 flex items-center gap-3">
              <span className="capitalize">{bot.runtime?.replace(/(\d+)/, ' $1')}</span>
              <span>·</span>
              <span>{bot.memory_mb}MB RAM</span>
              <span>·</span>
              <span className="font-mono text-xs">{bot.slug}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            {bot.status !== 'running' && bot.status !== 'starting' && (
              <button
                onClick={() => handleAction('start', () => botsApi.start(botId))}
                disabled={!!actionLoading}
                className="btn-primary flex items-center gap-2 text-sm"
              >
                {actionLoading === 'start' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                Start
              </button>
            )}
            {(bot.status === 'running' || bot.status === 'starting') && (
              <button
                onClick={() => handleAction('stop', () => botsApi.stop(botId))}
                disabled={!!actionLoading}
                className="btn-secondary flex items-center gap-2 text-sm"
              >
                {actionLoading === 'stop' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Square className="w-3 h-3" />}
                Stop
              </button>
            )}
            <button
              onClick={() => handleAction('restart', () => botsApi.restart(botId))}
              disabled={!!actionLoading || bot.status === 'stopped'}
              className="btn-secondary flex items-center gap-2 text-sm"
            >
              <RefreshCw className={clsx('w-3 h-3', actionLoading === 'restart' && 'animate-spin')} />
              Restart
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-0">
          {(['overview', 'logs', 'env', 'metrics', 'deployments', 'settings'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={clsx(
                'px-4 py-2.5 text-sm font-medium capitalize border-b-2 transition-colors -mb-px',
                tab === t
                  ? 'border-brand-500 text-brand-300'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="p-8">
        {tab === 'overview'     && <OverviewTab bot={bot} />}
        {tab === 'logs'         && <LogsTab botId={botId} />}
        {tab === 'env'          && <EnvTab botId={botId} showToast={showToast} />}
        {tab === 'metrics'      && <MetricsTab botId={botId} />}
        {tab === 'deployments'  && <DeploymentsTab bot={bot} showToast={showToast} mutateBot={mutateBot} />}
        {tab === 'settings'     && <SettingsTab bot={bot} mutateBot={mutateBot} showToast={showToast} router={router} />}
      </div>
    </div>
  );
}

// ── Overview Tab ────────────────────────────────────────────────────────────
function OverviewTab({ bot }: { bot: any }) {
  const uptimeH = Math.floor((bot.total_uptime_seconds || 0) / 3600);
  const uptimeM = Math.floor(((bot.total_uptime_seconds || 0) % 3600) / 60);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Uptime', value: `${uptimeH}h ${uptimeM}m`, icon: Clock },
          { label: 'Crash Count', value: bot.crash_count || 0, icon: AlertTriangle },
          { label: 'RAM Limit', value: `${bot.memory_mb}MB`, icon: Database },
          { label: 'CPU Shares', value: `${bot.cpu_shares}`, icon: Cpu },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card p-5">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-slate-500">{label}</span>
              <Icon className="w-3.5 h-3.5 text-slate-600" />
            </div>
            <div className="text-xl font-bold">{value}</div>
          </div>
        ))}
      </div>

      {bot.crash_count > 0 && (
        <div className="p-4 bg-red-950/30 border border-red-800/50 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
          <div className="text-sm">
            <span className="text-red-300 font-medium">Bot has crashed {bot.crash_count} time(s).</span>
            {bot.last_crash_at && (
              <span className="text-red-400/70"> Last crash {formatDistanceToNow(new Date(bot.last_crash_at), { addSuffix: true })}.</span>
            )}
            <span className="text-slate-400"> Check the Logs tab for details.</span>
          </div>
        </div>
      )}

      <div className="card p-5">
        <h3 className="font-medium mb-3 text-sm text-slate-400 uppercase tracking-wide">Configuration</h3>
        <div className="space-y-2 text-sm">
          {[
            ['Runtime', bot.runtime?.replace(/(\d+)/, ' $1')],
            ['Main file', bot.main_file || 'index.js'],
            ['Start command', bot.start_command || 'auto'],
            ['Build command', bot.build_command || 'none'],
            ['Region', bot.region],
            ['Created', bot.created_at ? format(new Date(bot.created_at), 'MMM d, yyyy') : '—'],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-1.5 border-b border-surface-3 last:border-0">
              <span className="text-slate-500">{k}</span>
              <span className="font-mono text-xs text-slate-300">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Logs Tab ────────────────────────────────────────────────────────────────
function LogsTab({ botId }: { botId: string }) {
  const [since, setSince] = useState('1h');
  const [lines, setLines] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const esRef = useRef<EventSource | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await logsApi.get(botId, since);
      setLines(res.data.lines || []);
    } finally {
      setLoading(false);
    }
  }, [botId, since]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);
  useEffect(() => {
    if (lines.length) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  const toggleStream = () => {
    if (streaming) {
      esRef.current?.close();
      setStreaming(false);
    } else {
      const token = localStorage.getItem('bf_token') || '';
      const es = new EventSource(`/api/logs/${botId}/stream?token=${token}`);
      es.onmessage = (e) => {
        const d = JSON.parse(e.data);
        setLines(prev => [...prev.slice(-1000), d]);
      };
      esRef.current = es;
      setStreaming(true);
    }
  };

  const classifyLine = (line: string) => {
    const l = line.toLowerCase();
    if (l.includes('error') || l.includes('err:') || l.includes('exception')) return 'log-error';
    if (l.includes('warn')) return 'log-warn';
    if (l.includes('✓') || l.includes('success') || l.includes('online')) return 'log-success';
    return 'log-info';
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select value={since} onChange={e => setSince(e.target.value)}
          className="input w-32 text-sm">
          {['15m','1h','6h','24h','7d'].map(v => (
            <option key={v} value={v}>{v === '15m' ? '15 min' : v === '1h' ? '1 hour' : v === '6h' ? '6 hours' : v === '24h' ? '24 hours' : '7 days'}</option>
          ))}
        </select>
        <button onClick={fetchLogs} className="btn-secondary text-sm flex items-center gap-2">
          <RefreshCw className={clsx('w-3 h-3', loading && 'animate-spin')} /> Refresh
        </button>
        <button onClick={toggleStream} className={clsx('text-sm flex items-center gap-2 px-3 py-2 rounded-lg border transition-all',
          streaming ? 'bg-green-950 border-green-700 text-green-300' : 'btn-secondary')}>
          <span className={clsx('w-2 h-2 rounded-full', streaming ? 'bg-green-400 animate-pulse' : 'bg-slate-500')} />
          {streaming ? 'Streaming...' : 'Live stream'}
        </button>
        <span className="text-xs text-slate-500 ml-auto">{lines.length} lines</span>
      </div>

      <div className="bg-surface-1 border border-surface-3 rounded-xl h-[500px] overflow-y-auto p-4">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : lines.length === 0 ? (
          <div className="text-center py-12 text-slate-500 font-mono text-sm">No logs found for this time range</div>
        ) : (
          lines.map((line, i) => (
            <div key={i} className="log-line flex gap-3">
              <span className="text-slate-600 select-none flex-shrink-0">
                {format(new Date(line.timestamp), 'HH:mm:ss')}
              </span>
              <span className={classifyLine(line.line)}>{line.line}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

// ── Env Tab ─────────────────────────────────────────────────────────────────
function EnvTab({ botId, showToast }: { botId: string; showToast: Function }) {
  const { data: vars, mutate } = useSWR(`env-${botId}`, () => envApi.list(botId).then(r => r.data));
  const [pairs, setPairs] = useState<{ key: string; value: string; is_secret: boolean }[]>([]);
  const [saving, setSaving] = useState(false);
  const [showValues, setShowValues] = useState(false);

  useEffect(() => {
    if (vars) {
      setPairs(vars.map((v: any) => ({ key: v.key, value: '', is_secret: v.is_secret })));
    }
  }, [vars]);

  const addPair = () => setPairs(p => [...p, { key: '', value: '', is_secret: false }]);
  const removePair = (i: number) => setPairs(p => p.filter((_, j) => j !== i));
  const updatePair = (i: number, field: string, val: any) =>
    setPairs(p => p.map((pair, j) => j === i ? { ...pair, [field]: val } : pair));

  const save = async () => {
    const toSave = pairs.filter(p => p.key && p.value);
    if (!toSave.length) return showToast('No new values to save (leave value empty to keep existing)', 'err');
    setSaving(true);
    try {
      await envApi.save(botId, toSave);
      await mutate();
      showToast('Environment variables saved. Restart bot to apply.');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to save', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          Variables are encrypted at rest. Values are write-only — fill in a value only to update it.
        </p>
        <button onClick={() => setShowValues(v => !v)} className="text-slate-400 hover:text-slate-200">
          {showValues ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="p-3 border-b border-surface-3 flex items-center gap-2 bg-surface-2 font-mono text-xs text-slate-500">
          <span className="flex-1">KEY</span>
          <span className="flex-1">VALUE</span>
          <span className="w-16">SECRET</span>
          <span className="w-6"></span>
        </div>
        <div className="divide-y divide-surface-3">
          {pairs.map((pair, i) => (
            <div key={i} className="flex items-center gap-2 p-3">
              <input
                value={pair.key}
                onChange={e => updatePair(i, 'key', e.target.value.toUpperCase())}
                placeholder="KEY_NAME"
                className="input font-mono text-xs flex-1"
              />
              <input
                value={pair.value}
                onChange={e => updatePair(i, 'value', e.target.value)}
                placeholder={pair.key ? '(unchanged)' : 'value'}
                type={pair.is_secret && !showValues ? 'password' : 'text'}
                className="input font-mono text-xs flex-1"
              />
              <div className="w-16 flex justify-center">
                <input
                  type="checkbox"
                  checked={pair.is_secret}
                  onChange={e => updatePair(i, 'is_secret', e.target.checked)}
                  className="accent-brand-500"
                />
              </div>
              <button onClick={() => removePair(i)} className="w-6 text-slate-600 hover:text-red-400 transition-colors">
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-3">
        <button onClick={addPair} className="btn-secondary text-sm">+ Add variable</button>
        <button onClick={save} disabled={saving} className="btn-primary text-sm flex items-center gap-2">
          {saving && <RefreshCw className="w-3 h-3 animate-spin" />}
          Save variables
        </button>
      </div>
    </div>
  );
}

// ── Metrics Tab ─────────────────────────────────────────────────────────────
function MetricsTab({ botId }: { botId: string }) {
  const [range, setRange] = useState('1h');
  const { data: metrics } = useSWR(
    `metrics-${botId}-${range}`,
    () => metricsApi.get(botId, range).then(r => r.data),
    { refreshInterval: 30000 }
  );

  const memData = (metrics?.timeseries?.memory || []).map(([ts, val]: any[]) => ({
    time: format(new Date(parseFloat(ts) * 1000), 'HH:mm'),
    value: Math.round(parseFloat(val) / 1024 / 1024),
  }));

  const cpuData = (metrics?.timeseries?.cpu || []).map(([ts, val]: any[]) => ({
    time: format(new Date(parseFloat(ts) * 1000), 'HH:mm'),
    value: parseFloat((parseFloat(val) * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        {['15m','1h','6h','24h','7d'].map(r => (
          <button key={r} onClick={() => setRange(r)}
            className={clsx('text-xs px-3 py-1.5 rounded-lg border transition-all',
              range === r ? 'bg-brand-600/20 border-brand-600/50 text-brand-300' : 'border-surface-3 text-slate-400 hover:text-slate-200')}>
            {r}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="text-sm font-medium mb-4 text-slate-300">Memory Usage (MB)</h3>
          {memData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={memData}>
                <defs>
                  <linearGradient id="memGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3d6ef7" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3d6ef7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#12151c', border: '1px solid #252b3b', borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="value" stroke="#3d6ef7" fill="url(#memGrad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[180px] flex items-center justify-center text-slate-500 text-sm">No data yet</div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-medium mb-4 text-slate-300">CPU Usage (%)</h3>
          {cpuData.length > 0 ? (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={cpuData}>
                <defs>
                  <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#12151c', border: '1px solid #252b3b', borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="value" stroke="#22c55e" fill="url(#cpuGrad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[180px] flex items-center justify-center text-slate-500 text-sm">No data yet</div>
          )}
        </div>
      </div>

      {metrics?.current && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            ['Total Uptime', `${Math.floor((metrics.current.total_uptime_seconds || 0) / 3600)}h`],
            ['Crash Count', metrics.current.crash_count || 0],
            ['RAM Limit', `${metrics.current.memory_mb}MB`],
            ['CPU Shares', metrics.current.cpu_shares],
          ].map(([k, v]) => (
            <div key={k} className="card p-4">
              <div className="text-xs text-slate-500 mb-1">{k}</div>
              <div className="text-lg font-bold">{v}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Deployments Tab ──────────────────────────────────────────────────────────
function DeploymentsTab({ bot, showToast, mutateBot }: { bot: any; showToast: Function; mutateBot: Function }) {
  const { data: deployments, mutate } = useSWR(
    `deployments-${bot.id}`,
    () => deploymentsApi.list(bot.id).then(r => r.data),
    { refreshInterval: 5000 }
  );
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const STATUS_COLOR: Record<string, string> = {
    success: 'text-green-400', failed: 'text-red-400',
    building: 'text-yellow-400', deploying: 'text-blue-400',
    pending: 'text-slate-400', cancelled: 'text-slate-500',
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await botsApi.deploy(bot.id, file);
      await mutate();
      await mutateBot();
      showToast('Deployment started! Watch the build log below.');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Upload failed', 'err');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <input ref={fileRef} type="file" accept=".zip" className="hidden" onChange={handleUpload} />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="btn-primary flex items-center gap-2 text-sm"
        >
          {uploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? 'Uploading...' : 'Upload .zip'}
        </button>
        <p className="text-xs text-slate-500">Upload a .zip of your bot code. Max 100MB.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-surface-3">
          {!deployments?.length ? (
            <div className="p-8 text-center text-slate-500 text-sm">No deployments yet</div>
          ) : deployments.map((d: any) => (
            <div key={d.id} className="p-4">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-3">
                  <span className={`text-sm font-medium capitalize ${STATUS_COLOR[d.status] || 'text-slate-400'}`}>
                    {d.status}
                  </span>
                  <span className="text-xs text-slate-500">{d.trigger}</span>
                </div>
                <span className="text-xs text-slate-500">
                  {formatDistanceToNow(new Date(d.created_at), { addSuffix: true })}
                </span>
              </div>
              {d.build_log && (
                <pre className="mt-2 p-3 bg-surface-2 rounded-lg text-xs font-mono text-slate-300 overflow-x-auto max-h-32 overflow-y-auto">
                  {d.build_log}
                </pre>
              )}
              {d.error_message && (
                <div className="mt-2 text-xs text-red-400 bg-red-950/30 border border-red-800/30 rounded-lg p-2">
                  {d.error_message}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Settings Tab ─────────────────────────────────────────────────────────────
function SettingsTab({ bot, mutateBot, showToast, router }: any) {
  const [form, setForm] = useState({ name: bot.name, description: bot.description || '', main_file: bot.main_file || '', build_command: bot.build_command || '', start_command: bot.start_command || '' });
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await botsApi.update(bot.id, form);
      await mutateBot();
      showToast('Settings saved');
    } catch {
      showToast('Failed to save', 'err');
    } finally {
      setSaving(false);
    }
  };

  const saveToken = async () => {
    if (!token) return;
    try {
      await botsApi.setToken(bot.id, token);
      setToken('');
      showToast('Bot token updated');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to update token', 'err');
    }
  };

  const deleteBot = async () => {
    try {
      await botsApi.delete(bot.id);
      router.push('/dashboard');
    } catch {
      showToast('Failed to delete bot', 'err');
    }
  };

  return (
    <div className="space-y-6 max-w-xl">
      {/* General */}
      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">General</h3>
        {[
          { label: 'Bot Name', key: 'name', placeholder: 'My Awesome Bot' },
          { label: 'Description', key: 'description', placeholder: 'What does your bot do?' },
          { label: 'Main File', key: 'main_file', placeholder: 'index.js' },
          { label: 'Build Command', key: 'build_command', placeholder: 'npm run build' },
          { label: 'Start Command', key: 'start_command', placeholder: 'node index.js' },
        ].map(({ label, key, placeholder }) => (
          <div key={key}>
            <label className="label">{label}</label>
            <input className="input text-sm" placeholder={placeholder}
              value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
          </div>
        ))}
        <button onClick={save} disabled={saving} className="btn-primary text-sm">
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </div>

      {/* Token */}
      <div className="card p-5 space-y-3">
        <h3 className="font-semibold text-sm uppercase tracking-wide text-slate-400">
          <span className="flex items-center gap-2"><Key className="w-3.5 h-3.5" /> Discord Bot Token</span>
        </h3>
        {bot.bot_token_masked && (
          <div className="text-xs font-mono text-slate-500 bg-surface-2 px-3 py-2 rounded-lg">
            Current: {bot.bot_token_masked}
          </div>
        )}
        <input
          type="password"
          className="input text-sm font-mono"
          placeholder="Paste new bot token..."
          value={token}
          onChange={e => setToken(e.target.value)}
        />
        <p className="text-xs text-slate-500">Tokens are AES-256 encrypted. Never shared or exposed in logs.</p>
        <button onClick={saveToken} disabled={!token} className="btn-primary text-sm">Update token</button>
      </div>

      {/* Danger zone */}
      <div className="card p-5 border-red-900/50">
        <h3 className="font-semibold text-sm uppercase tracking-wide text-red-400 mb-3">Danger Zone</h3>
        {!showDeleteConfirm ? (
          <button onClick={() => setShowDeleteConfirm(true)} className="btn-danger text-sm flex items-center gap-2">
            <Trash2 className="w-4 h-4" /> Delete bot
          </button>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-red-300">This will permanently delete <strong>{bot.name}</strong> and all its data. This cannot be undone.</p>
            <div className="flex gap-2">
              <button onClick={deleteBot} className="btn-danger text-sm">Yes, delete permanently</button>
              <button onClick={() => setShowDeleteConfirm(false)} className="btn-secondary text-sm">Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
