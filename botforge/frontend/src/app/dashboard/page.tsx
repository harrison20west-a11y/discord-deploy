'use client';
import useSWR from 'swr';
import Link from 'next/link';
import { Plus, Activity, Cpu, Clock, AlertTriangle, Bot, ChevronRight, RefreshCw } from 'lucide-react';
import { botsApi } from '../../lib/api';
import { useAuthStore } from '../../store/auth';
import { formatDistanceToNow } from 'date-fns';

const STATUS_CONFIG: Record<string, { label: string; color: string; dotClass: string }> = {
  running:   { label: 'Running',   color: 'text-green-400',  dotClass: 'status-running' },
  stopped:   { label: 'Stopped',   color: 'text-slate-400',  dotClass: 'status-stopped' },
  starting:  { label: 'Starting',  color: 'text-yellow-400', dotClass: 'status-starting' },
  crashed:   { label: 'Crashed',   color: 'text-red-400',    dotClass: 'status-crashed' },
  error:     { label: 'Error',     color: 'text-red-400',    dotClass: 'status-error' },
  deploying: { label: 'Deploying', color: 'text-blue-400',   dotClass: 'status-deploying' },
};

const TIER_LIMITS: Record<string, number> = { free: 1, hobby: 3, pro: 10, business: 50 };

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { data: bots, isLoading, mutate } = useSWR('bots', () => botsApi.list().then(r => r.data), {
    refreshInterval: 15000,
  });

  const runningCount = bots?.filter((b: any) => b.status === 'running').length ?? 0;
  const crashedCount = bots?.filter((b: any) => b.status === 'crashed').length ?? 0;
  const tierLimit = TIER_LIMITS[user?.tier || 'free'];
  const usedBots = bots?.length ?? 0;

  return (
    <div className="p-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Welcome back, {user?.username}</h1>
          <p className="text-slate-400 mt-1 text-sm">
            {usedBots} of {tierLimit} bots used — <span className="capitalize">{user?.tier}</span> plan
          </p>
        </div>
        <Link href="/dashboard/bots/new" className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          New Bot
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Total Bots', value: usedBots, icon: Bot, color: 'text-brand-400' },
          { label: 'Running', value: runningCount, icon: Activity, color: 'text-green-400' },
          { label: 'Crashed', value: crashedCount, icon: AlertTriangle, color: 'text-red-400' },
          { label: 'Slots Left', value: tierLimit - usedBots, icon: Plus, color: 'text-slate-400' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-slate-400">{label}</span>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div className="text-2xl font-bold">{value}</div>
          </div>
        ))}
      </div>

      {/* Upgrade prompt */}
      {usedBots >= tierLimit && (
        <div className="mb-6 p-4 bg-brand-950 border border-brand-800 rounded-xl flex items-center justify-between">
          <div className="text-sm text-brand-300">
            You've reached your <span className="font-bold capitalize">{user?.tier}</span> plan limit.
            Upgrade to add more bots.
          </div>
          <Link href="/dashboard/billing" className="btn-primary text-sm py-1.5">
            Upgrade plan
          </Link>
        </div>
      )}

      {/* Bot list */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-3">
          <h2 className="font-semibold">Your Bots</h2>
          <button onClick={() => mutate()} className="text-slate-400 hover:text-slate-200 transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto" />
          </div>
        ) : bots?.length === 0 ? (
          <div className="p-12 text-center">
            <Bot className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400 mb-4">No bots yet. Deploy your first one!</p>
            <Link href="/dashboard/bots/new" className="btn-primary inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> Deploy a bot
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-surface-3">
            {bots?.map((bot: any) => {
              const cfg = STATUS_CONFIG[bot.status] || STATUS_CONFIG.stopped;
              return (
                <Link
                  key={bot.id}
                  href={`/dashboard/bots/${bot.id}`}
                  className="flex items-center px-6 py-4 hover:bg-surface-2 transition-colors group"
                >
                  <div className="flex-1 flex items-center gap-4">
                    <div className="w-9 h-9 rounded-lg bg-surface-3 border border-surface-4 flex items-center justify-center">
                      <Bot className="w-4 h-4 text-slate-400" />
                    </div>
                    <div>
                      <div className="font-medium">{bot.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        <span className="capitalize">{bot.runtime?.replace(/(\d+)/, ' $1')}</span>
                        {bot.last_deploy_at && (
                          <>
                            <span>·</span>
                            <Clock className="w-3 h-3" />
                            <span>Deployed {formatDistanceToNow(new Date(bot.last_deploy_at), { addSuffix: true })}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className={`flex items-center gap-2 text-sm ${cfg.color}`}>
                      <span className={`status-dot ${cfg.dotClass}`} />
                      {cfg.label}
                    </div>
                    {bot.crash_count > 0 && (
                      <span className="text-xs bg-red-900/30 text-red-400 border border-red-800/50 px-2 py-0.5 rounded-full">
                        {bot.crash_count} crash{bot.crash_count !== 1 ? 'es' : ''}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400 transition-colors" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
