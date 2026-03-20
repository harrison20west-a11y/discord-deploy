'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Bot, Zap } from 'lucide-react';
import { botsApi } from '../../../../lib/api';
import { useAuthStore } from '../../../../store/auth';
import { clsx } from 'clsx';

const RUNTIMES = [
  { id: 'nodejs20',  label: 'Node.js 20', desc: 'discord.js, eris, oceanic.js', icon: '⬡' },
  { id: 'nodejs18',  label: 'Node.js 18', desc: 'LTS — discord.js v14+',        icon: '⬡' },
  { id: 'python311', label: 'Python 3.11', desc: 'discord.py, nextcord, py-cord', icon: '🐍' },
  { id: 'python310', label: 'Python 3.10', desc: 'discord.py v2',                icon: '🐍' },
];

export default function NewBotPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [form, setForm] = useState({
    name: '',
    runtime: 'nodejs20',
    description: '',
    main_file: '',
    build_command: '',
    start_command: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const defaultMainFile = form.runtime.startsWith('python') ? 'main.py' : 'index.js';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await botsApi.create({
        ...form,
        main_file: form.main_file || defaultMainFile,
      });
      router.push(`/dashboard/bots/${res.data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Failed to create bot');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl animate-fade-in">
      <Link href="/dashboard" className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-300 mb-6 w-fit transition-colors">
        <ChevronLeft className="w-4 h-4" /> Back
      </Link>

      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-brand-900 border border-brand-700 flex items-center justify-center">
          <Bot className="w-5 h-5 text-brand-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">New Bot</h1>
          <p className="text-slate-400 text-sm">Configure your bot's hosting environment</p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-6">
        {error && (
          <div className="p-3 bg-red-950/50 border border-red-800 text-red-300 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* Name */}
        <div>
          <label className="label">Bot Name *</label>
          <input
            className="input"
            placeholder="My Awesome Bot"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            required
            maxLength={128}
          />
        </div>

        {/* Runtime */}
        <div>
          <label className="label">Runtime *</label>
          <div className="grid grid-cols-2 gap-3">
            {RUNTIMES.map(rt => (
              <button
                key={rt.id}
                type="button"
                onClick={() => setForm(f => ({ ...f, runtime: rt.id }))}
                className={clsx(
                  'p-3 rounded-lg border text-left transition-all',
                  form.runtime === rt.id
                    ? 'bg-brand-950 border-brand-600 ring-1 ring-brand-600'
                    : 'bg-surface-2 border-surface-4 hover:border-surface-3'
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span>{rt.icon}</span>
                  <span className="font-medium text-sm">{rt.label}</span>
                </div>
                <div className="text-xs text-slate-500">{rt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="label">Description <span className="text-slate-600">(optional)</span></label>
          <input
            className="input"
            placeholder="What does your bot do?"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          />
        </div>

        {/* Advanced */}
        <details className="group">
          <summary className="text-sm text-slate-400 cursor-pointer hover:text-slate-200 transition-colors list-none flex items-center gap-2">
            <span className="group-open:rotate-90 transition-transform inline-block">▶</span>
            Advanced configuration
          </summary>
          <div className="mt-4 space-y-4 pl-4 border-l border-surface-3">
            <div>
              <label className="label">Main file</label>
              <input
                className="input font-mono text-sm"
                placeholder={defaultMainFile}
                value={form.main_file}
                onChange={e => setForm(f => ({ ...f, main_file: e.target.value }))}
              />
              <p className="text-xs text-slate-600 mt-1">Leave blank to use default ({defaultMainFile})</p>
            </div>
            <div>
              <label className="label">Build command</label>
              <input
                className="input font-mono text-sm"
                placeholder="npm run build"
                value={form.build_command}
                onChange={e => setForm(f => ({ ...f, build_command: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Start command</label>
              <input
                className="input font-mono text-sm"
                placeholder={form.runtime.startsWith('python') ? 'python main.py' : 'node index.js'}
                value={form.start_command}
                onChange={e => setForm(f => ({ ...f, start_command: e.target.value }))}
              />
            </div>
          </div>
        </details>

        <div className="pt-2 flex items-center gap-3">
          <button type="submit" disabled={loading || !form.name} className="btn-primary flex items-center gap-2">
            {loading ? (
              <><Zap className="w-4 h-4 animate-pulse" /> Creating...</>
            ) : (
              <><Bot className="w-4 h-4" /> Create bot</>
            )}
          </button>
          <Link href="/dashboard" className="btn-secondary text-sm">Cancel</Link>
        </div>

        <p className="text-xs text-slate-600">
          After creating, go to the <strong>Deployments</strong> tab to upload your code,
          then <strong>Settings</strong> to set your bot token.
        </p>
      </form>
    </div>
  );
}
