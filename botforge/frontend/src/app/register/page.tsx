'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bot, Check } from 'lucide-react';
import { useAuthStore } from '../../store/auth';

export default function RegisterPage() {
  const [form, setForm] = useState({ email: '', username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuthStore();
  const router = useRouter();
  const params = useSearchParams();
  const plan = params.get('plan') || 'free';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await register(form.email, form.username, form.password);
      router.push(plan !== 'free' ? `/dashboard/billing?upgrade=${plan}` : '/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
            <Bot className="text-brand-400 w-6 h-6" />
            BotForge
          </Link>
          <h1 className="text-2xl font-bold mt-4">Create your account</h1>
          <p className="text-slate-400 text-sm mt-1">Start for free, upgrade anytime</p>
        </div>

        {plan !== 'free' && (
          <div className="mb-4 p-3 bg-brand-950 border border-brand-800 rounded-xl text-sm text-brand-300 text-center capitalize">
            You'll be set up on the <strong>{plan}</strong> plan after registration
          </div>
        )}

        <form onSubmit={submit} className="card p-6 space-y-4">
          {error && (
            <div className="bg-red-950/50 border border-red-800 text-red-300 text-sm px-3 py-2 rounded-lg">
              {error}
            </div>
          )}
          <div>
            <label className="label">Email</label>
            <input type="email" className="input" placeholder="you@example.com"
              value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
          </div>
          <div>
            <label className="label">Username</label>
            <input type="text" className="input" placeholder="cooldevname" minLength={3} maxLength={32} pattern="[a-zA-Z0-9]+"
              value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} required />
            <p className="text-xs text-slate-600 mt-1">Letters and numbers only, 3–32 characters</p>
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" className="input" placeholder="At least 8 characters" minLength={8}
              value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <div className="mt-4 space-y-2">
          {['No credit card required', '1 free bot forever', 'Deploy in under 60 seconds'].map(t => (
            <div key={t} className="flex items-center gap-2 text-xs text-slate-500">
              <Check className="w-3.5 h-3.5 text-green-500" />
              {t}
            </div>
          ))}
        </div>

        <p className="text-center text-sm text-slate-500 mt-4">
          Already have an account?{' '}
          <Link href="/login" className="text-brand-400 hover:text-brand-300">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
