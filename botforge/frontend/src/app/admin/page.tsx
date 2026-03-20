'use client';
import { useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Users, Bot, DollarSign, Settings, Activity, BarChart2,
  Search, AlertTriangle, CheckCircle, ChevronRight, Shield,
  Ban, UserCheck, Zap, Eye, RefreshCw, TrendingUp
} from 'lucide-react';
import { ownerApi } from '../../../lib/api';
import { formatDistanceToNow, format } from 'date-fns';
import { useAuthStore } from '../../../store/auth';
import { clsx } from 'clsx';

type OwnerTab = 'stats' | 'users' | 'bots' | 'revenue' | 'settings' | 'activity';

export default function OwnerPanelPage() {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<OwnerTab>('stats');
  const [toast, setToast] = useState<{ msg: string; type: 'ok'|'err' }|null>(null);

  const showToast = (msg: string, type: 'ok'|'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  if (!user || !['admin','owner'].includes(user.role)) {
    return <div className="p-8 text-slate-400">Access denied.</div>;
  }

  const TABS: { id: OwnerTab; label: string; icon: any }[] = [
    { id: 'stats',    label: 'Platform Stats', icon: BarChart2 },
    { id: 'users',    label: 'Users',           icon: Users },
    { id: 'bots',     label: 'All Bots',        icon: Bot },
    { id: 'revenue',  label: 'Revenue',         icon: DollarSign },
    { id: 'activity', label: 'Activity Log',    icon: Activity },
    { id: 'settings', label: 'Platform Config', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-surface">
      {toast && (
        <div className={clsx(
          'fixed top-4 right-4 z-50 px-4 py-3 rounded-lg border text-sm font-medium shadow-lg flex items-center gap-2 animate-slide-up',
          toast.type === 'ok' ? 'bg-green-950 border-green-800 text-green-300' : 'bg-red-950 border-red-800 text-red-300'
        )}>
          {toast.type === 'ok' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Owner Panel Header */}
      <div className="border-b border-surface-3 bg-surface-1">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-900 border border-purple-700 flex items-center justify-center">
              <Shield className="w-4 h-4 text-purple-300" />
            </div>
            <div>
              <h1 className="font-bold">{user.role === 'owner' ? 'Owner Panel' : 'Admin Panel'}</h1>
              <p className="text-xs text-slate-500">Signed in as {user.email}</p>
            </div>
          </div>
          <Link href="/dashboard" className="btn-secondary text-sm">← User Dashboard</Link>
        </div>

        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-6 flex gap-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={clsx(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors -mb-px',
                tab === id ? 'border-purple-500 text-purple-300' : 'border-transparent text-slate-500 hover:text-slate-300'
              )}>
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {tab === 'stats'    && <StatsTab />}
        {tab === 'users'    && <UsersTab showToast={showToast} isOwner={user.role === 'owner'} />}
        {tab === 'bots'     && <AllBotsTab showToast={showToast} />}
        {tab === 'revenue'  && <RevenueTab />}
        {tab === 'activity' && <ActivityTab />}
        {tab === 'settings' && <SettingsTab showToast={showToast} isOwner={user.role === 'owner'} />}
      </div>
    </div>
  );
}

// ── Stats Tab ────────────────────────────────────────────────────────────────
function StatsTab() {
  const { data: stats } = useSWR('owner-stats', () => ownerApi.stats().then(r => r.data), { refreshInterval: 30000 });
  if (!stats) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /></div>;

  const { users, bots, revenue, topActions } = stats;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Revenue KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'MRR', value: `$${((revenue.mrr_cents || 0) / 100).toFixed(0)}`, sub: 'Last 30 days', icon: TrendingUp, color: 'text-green-400' },
          { label: 'Total Revenue', value: `$${((revenue.total_revenue_cents || 0) / 100).toFixed(0)}`, sub: 'All time', icon: DollarSign, color: 'text-green-400' },
          { label: 'Today', value: `$${((revenue.today_cents || 0) / 100).toFixed(0)}`, sub: 'Revenue today', icon: DollarSign, color: 'text-brand-400' },
          { label: 'Open Invoices', value: revenue.open_invoices || 0, sub: 'Awaiting payment', icon: AlertTriangle, color: 'text-yellow-400' },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="card p-5 bg-surface-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-500">{label}</span>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div className="text-2xl font-bold">{value}</div>
            <div className="text-xs text-slate-500 mt-1">{sub}</div>
          </div>
        ))}
      </div>

      {/* User / Bot stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="font-semibold mb-4 text-sm uppercase tracking-wide text-slate-400">Users</h3>
          <div className="space-y-3">
            {[
              ['Total users', users.total],
              ['New today', users.new_today],
              ['New this week', users.new_this_week],
              ['Suspended', users.suspended_count],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm">
                <span className="text-slate-400">{k}</span>
                <span className="font-mono font-bold">{v}</span>
              </div>
            ))}
            <div className="border-t border-surface-3 pt-3 grid grid-cols-4 gap-2 text-center">
              {[['Free', users.free_count, 'text-slate-400'], ['Hobby', users.hobby_count, 'text-blue-400'],
                ['Pro', users.pro_count, 'text-brand-400'], ['Biz', users.business_count, 'text-purple-400']].map(([label, val, color]) => (
                <div key={label}>
                  <div className={`text-lg font-bold ${color}`}>{val}</div>
                  <div className="text-xs text-slate-500">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="font-semibold mb-4 text-sm uppercase tracking-wide text-slate-400">Bots</h3>
          <div className="space-y-3">
            {[
              ['Total bots', bots.total],
              ['Running now', bots.running],
              ['Crashed', bots.crashed],
              ['Stopped', bots.stopped],
              ['New today', bots.new_today],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm">
                <span className="text-slate-400">{k}</span>
                <span className="font-mono font-bold">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top actions */}
      <div className="card p-5">
        <h3 className="font-semibold mb-4 text-sm uppercase tracking-wide text-slate-400">Top Actions (Last 24h)</h3>
        <div className="space-y-2">
          {topActions?.map((a: any) => (
            <div key={a.action} className="flex justify-between text-sm">
              <span className="font-mono text-slate-300 text-xs">{a.action}</span>
              <span className="text-slate-400">{a.count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Users Tab ────────────────────────────────────────────────────────────────
function UsersTab({ showToast, isOwner }: { showToast: Function; isOwner: boolean }) {
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('');
  const [actionLoading, setActionLoading] = useState('');

  const { data, mutate } = useSWR(
    ['owner-users', search, tier],
    () => ownerApi.users({ search, tier }).then(r => r.data),
    { refreshInterval: 15000 }
  );

  const doAction = async (id: string, action: string, fn: () => Promise<any>) => {
    setActionLoading(`${id}-${action}`);
    try {
      await fn();
      await mutate();
      showToast('Action completed');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Action failed', 'err');
    } finally {
      setActionLoading('');
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search email or username..." className="input pl-9 text-sm" />
        </div>
        <select value={tier} onChange={e => setTier(e.target.value)} className="input w-36 text-sm">
          <option value="">All tiers</option>
          <option value="free">Free</option>
          <option value="hobby">Hobby</option>
          <option value="pro">Pro</option>
          <option value="business">Business</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-3 bg-surface-2">
              {['User', 'Tier', 'Bots', 'Joined', 'Status', 'Actions'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-3">
            {data?.users?.map((u: any) => (
              <tr key={u.id} className="hover:bg-surface-2 transition-colors">
                <td className="px-4 py-3">
                  <div className="font-medium">{u.username}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={clsx('text-xs font-medium capitalize px-2 py-0.5 rounded-full border',
                    u.tier === 'pro' ? 'bg-brand-950 border-brand-800 text-brand-300' :
                    u.tier === 'business' ? 'bg-purple-950 border-purple-800 text-purple-300' :
                    u.tier === 'hobby' ? 'bg-blue-950 border-blue-800 text-blue-300' :
                    'bg-surface-3 border-surface-4 text-slate-400')}>
                    {u.tier}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-300">{u.bot_count}</td>
                <td className="px-4 py-3 text-slate-500 text-xs">
                  {format(new Date(u.created_at), 'MMM d, yyyy')}
                </td>
                <td className="px-4 py-3">
                  {u.is_suspended
                    ? <span className="text-xs text-red-400">Suspended</span>
                    : <span className="text-xs text-green-400">Active</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    {isOwner && (
                      <>
                        {!u.is_suspended ? (
                          <button
                            onClick={() => {
                              const reason = prompt('Suspension reason:');
                              if (reason) doAction(u.id, 'suspend', () => ownerApi.suspendUser(u.id, reason));
                            }}
                            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-950/30 rounded transition-colors"
                            title="Suspend user"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => doAction(u.id, 'unsuspend', () => ownerApi.unsuspendUser(u.id))}
                            className="p-1.5 text-slate-500 hover:text-green-400 hover:bg-green-950/30 rounded transition-colors"
                            title="Unsuspend user"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => {
                            const reason = prompt('Reason for impersonation (required for audit):');
                            if (!reason) return;
                            ownerApi.impersonate(u.id, reason).then(res => {
                              localStorage.setItem('bf_token', res.data.token);
                              window.location.href = '/dashboard';
                            }).catch(() => showToast('Impersonation failed', 'err'));
                          }}
                          className="p-1.5 text-slate-500 hover:text-purple-400 hover:bg-purple-950/30 rounded transition-colors"
                          title="Impersonate user"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.total > 0 && (
          <div className="px-4 py-3 border-t border-surface-3 text-xs text-slate-500">
            {data.total} total users
          </div>
        )}
      </div>
    </div>
  );
}

// ── All Bots Tab ─────────────────────────────────────────────────────────────
function AllBotsTab({ showToast }: { showToast: Function }) {
  const [statusFilter, setStatusFilter] = useState('');
  const { data: bots, mutate } = useSWR(
    ['owner-bots', statusFilter],
    () => ownerApi.allBots({ status: statusFilter || undefined }).then(r => r.data),
    { refreshInterval: 10000 }
  );

  const STATUS_COLOR: Record<string,string> = {
    running: 'text-green-400', crashed: 'text-red-400',
    stopped: 'text-slate-400', starting: 'text-yellow-400',
    error: 'text-red-400', deploying: 'text-blue-400',
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex gap-3">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input w-40 text-sm">
          <option value="">All statuses</option>
          {['running','stopped','crashed','starting','error','deploying'].map(s => (
            <option key={s} value={s} className="capitalize">{s}</option>
          ))}
        </select>
        <button onClick={() => mutate()} className="btn-secondary text-sm flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-3 bg-surface-2">
              {['Bot', 'Owner', 'Status', 'Runtime', 'Crashes', 'Actions'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-3">
            {bots?.map((bot: any) => (
              <tr key={bot.id} className="hover:bg-surface-2 transition-colors">
                <td className="px-4 py-3">
                  <div className="font-medium">{bot.name}</div>
                  <div className="text-xs font-mono text-slate-600">{bot.slug}</div>
                </td>
                <td className="px-4 py-3 text-slate-400 text-xs">
                  {bot.user_username}<br/>{bot.user_email}
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs ${STATUS_COLOR[bot.status] || 'text-slate-400'} capitalize`}>{bot.status}</span>
                </td>
                <td className="px-4 py-3 text-slate-400 text-xs capitalize">
                  {bot.runtime?.replace(/(\d+)/, ' $1')}
                </td>
                <td className="px-4 py-3">
                  {bot.crash_count > 0 ? <span className="text-red-400 text-xs">{bot.crash_count}</span> : <span className="text-slate-500 text-xs">0</span>}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => ownerApi.forceStopBot(bot.id).then(() => { mutate(); showToast('Bot force-stopped'); }).catch(() => showToast('Failed', 'err'))}
                    className="text-xs text-slate-500 hover:text-red-400 transition-colors px-2 py-1 rounded border border-surface-4 hover:border-red-800"
                  >
                    Force stop
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Revenue Tab ─────────────────────────────────────────────────────────────
function RevenueTab() {
  const { data } = useSWR('owner-revenue', () => ownerApi.revenue().then(r => r.data));
  if (!data) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="font-semibold mb-4 text-sm text-slate-400 uppercase">Monthly Revenue</h3>
          <div className="space-y-2">
            {data.monthly?.map((m: any) => (
              <div key={m.month} className="flex justify-between text-sm">
                <span className="text-slate-400">{format(new Date(m.month), 'MMM yyyy')}</span>
                <span className="font-mono">${(m.revenue_cents / 100).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold mb-4 text-sm text-slate-400 uppercase">Top Customers</h3>
          <div className="space-y-2">
            {data.topCustomers?.map((c: any) => (
              <div key={c.email} className="flex justify-between text-sm">
                <span className="text-slate-400">{c.username}</span>
                <span className="font-mono">${(c.total_paid_cents / 100).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card overflow-hidden">
        <h3 className="font-semibold px-5 py-4 border-b border-surface-3 text-sm text-slate-400 uppercase">Recent Invoices</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-surface-2 border-b border-surface-3">
              {['User', 'Amount', 'Date', 'Status'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-3">
            {data.recent?.map((inv: any) => (
              <tr key={inv.id} className="hover:bg-surface-2">
                <td className="px-4 py-3 text-slate-300">{inv.username}</td>
                <td className="px-4 py-3 font-mono">${(inv.amount_cents / 100).toFixed(2)}</td>
                <td className="px-4 py-3 text-slate-500 text-xs">{format(new Date(inv.created_at), 'MMM d, yyyy')}</td>
                <td className="px-4 py-3"><span className="text-green-400 text-xs capitalize">{inv.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Activity Tab ─────────────────────────────────────────────────────────────
function ActivityTab() {
  const { data } = useSWR('owner-activity', () => ownerApi.activity({ limit: 200 }).then(r => r.data), { refreshInterval: 15000 });
  const ACTION_COLOR: Record<string,string> = {
    'user.suspend': 'text-red-400', 'bot.force_stop': 'text-red-400',
    'user.impersonate': 'text-purple-400', 'user.register': 'text-green-400',
    'bot.create': 'text-blue-400', 'bot.delete': 'text-orange-400',
  };

  return (
    <div className="card overflow-hidden animate-fade-in">
      <div className="divide-y divide-surface-3 max-h-[600px] overflow-y-auto">
        {data?.map((log: any) => (
          <div key={log.id} className="flex items-start gap-4 px-5 py-3 hover:bg-surface-2 transition-colors">
            <span className={`text-xs font-mono font-medium mt-0.5 w-36 flex-shrink-0 ${ACTION_COLOR[log.action] || 'text-slate-400'}`}>
              {log.action}
            </span>
            <div className="flex-1 min-w-0">
              <span className="text-sm text-slate-300">{log.actor_email}</span>
              {log.metadata && (
                <span className="text-xs text-slate-600 font-mono ml-2">
                  {JSON.stringify(log.metadata).slice(0, 80)}
                </span>
              )}
            </div>
            <span className="text-xs text-slate-600 flex-shrink-0">
              {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Settings Tab ─────────────────────────────────────────────────────────────
function SettingsTab({ showToast, isOwner }: { showToast: Function; isOwner: boolean }) {
  const { data: settings, mutate } = useSWR('owner-settings', () => ownerApi.settings().then(r => r.data));
  const [saving, setSaving] = useState('');

  if (!isOwner) return <div className="text-slate-400 text-sm">Only the platform owner can change these settings.</div>;

  const toggle = async (key: string, currentVal: any) => {
    const newVal = !JSON.parse(JSON.stringify(currentVal));
    setSaving(key);
    try {
      await ownerApi.updateSetting(key, newVal);
      await mutate();
      showToast(`${key} updated`);
    } catch {
      showToast('Failed to update', 'err');
    } finally {
      setSaving('');
    }
  };

  const BOOLEAN_SETTINGS = ['free_tier_enabled', 'signup_enabled', 'maintenance_mode', 'featured_bots_enabled'];

  return (
    <div className="space-y-4 max-w-xl animate-fade-in">
      {settings?.map((s: any) => (
        <div key={s.key} className="card p-4 flex items-center justify-between">
          <div>
            <div className="font-medium text-sm">{s.key}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.description}</div>
            <div className="text-xs font-mono text-slate-600 mt-1">Current: {JSON.stringify(s.value)}</div>
          </div>
          {BOOLEAN_SETTINGS.includes(s.key) && (
            <button
              onClick={() => toggle(s.key, s.value)}
              disabled={saving === s.key}
              className={clsx(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0',
                s.value ? 'bg-brand-600' : 'bg-surface-4'
              )}
            >
              <span className={clsx(
                'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                s.value ? 'translate-x-6' : 'translate-x-1'
              )} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
