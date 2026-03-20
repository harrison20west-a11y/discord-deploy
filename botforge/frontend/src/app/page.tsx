'use client';
import Link from 'next/link';
import { Zap, Shield, BarChart2, RefreshCw, Terminal, GitBranch, ChevronRight, Check, Bot } from 'lucide-react';

const PLANS = [
  { id: 'free', name: 'Free', price: '$0', period: '/mo', bots: 1, ram: '256MB', storage: '500MB',
    features: ['1 Discord bot', '256MB RAM', '500MB storage', 'Community support', 'Auto-restart'],
    cta: 'Start for free', href: '/register', highlight: false },
  { id: 'hobby', name: 'Hobby', price: '$5', period: '/mo', bots: 3, ram: '512MB', storage: '2GB',
    features: ['3 bots', '512MB RAM each', '2GB storage', 'Email support', '99.5% uptime SLA'],
    cta: 'Get started', href: '/register?plan=hobby', highlight: false },
  { id: 'pro', name: 'Pro', price: '$15', period: '/mo', bots: 10, ram: '1GB', storage: '10GB',
    features: ['10 bots', '1GB RAM each', '10GB storage', 'Priority support', '99.9% SLA', 'GitHub deploy', 'Webhooks'],
    cta: 'Go Pro', href: '/register?plan=pro', highlight: true },
  { id: 'business', name: 'Business', price: '$49', period: '/mo', bots: 50, ram: '4GB', storage: '50GB',
    features: ['50 bots', '4GB RAM each', '50GB storage', 'Dedicated support', '99.99% SLA', 'Custom runtimes', 'SLA contract'],
    cta: 'Contact us', href: '/register?plan=business', highlight: false },
];

const FEATURES = [
  { icon: Zap, title: 'One-Click Deploy', desc: 'Upload a ZIP, set your token, and you\'re live. No Docker, no YAML, no cloud console.' },
  { icon: RefreshCw, title: 'Auto-Restart', desc: 'Your bot crashes? We restart it automatically. CrashLoopBackOff is our problem, not yours.' },
  { icon: Terminal, title: 'Real-Time Logs', desc: 'Stream your bot\'s stdout/stderr live. Filter by time range. Search. No extra setup.' },
  { icon: Shield, title: 'Token Vault', desc: 'Bot tokens are AES-256 encrypted at rest. Never exposed in logs or UI.' },
  { icon: BarChart2, title: 'Metrics & Uptime', desc: 'RAM usage, CPU, uptime percentage, crash history — all in one dashboard.' },
  { icon: GitBranch, title: 'GitHub Deploy', desc: 'Push to main, we deploy. Auto-deploy on every commit with build logs.' },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-surface text-slate-100">
      {/* Nav */}
      <nav className="border-b border-surface-3 sticky top-0 z-50 backdrop-blur-xl bg-surface/80">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-xl">
            <Bot className="text-brand-400 w-6 h-6" />
            <span>BotForge</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-400">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
            <a href="https://docs.botforge.io" className="hover:text-white transition-colors">Docs</a>
            <Link href="/login" className="hover:text-white transition-colors">Sign in</Link>
            <Link href="/register" className="btn-primary text-sm py-1.5">
              Get started free
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 pt-24 pb-20 text-center">
        <div className="inline-flex items-center gap-2 bg-brand-950 border border-brand-800 rounded-full px-4 py-1.5 text-sm text-brand-300 mb-6">
          <span className="w-2 h-2 rounded-full bg-accent-green animate-pulse"></span>
          Discord bot hosting, done right
        </div>

        <h1 className="text-5xl sm:text-6xl font-bold tracking-tight mb-6 leading-tight">
          Host your Discord bot
          <br />
          <span className="text-brand-400">in 60 seconds</span>
        </h1>

        <p className="text-xl text-slate-400 max-w-2xl mx-auto mb-10">
          Upload your code, paste your token, and click deploy. BotForge handles
          the servers, uptime, auto-restart, logs, and monitoring — so you can
          focus on building.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/register" className="btn-primary text-base px-8 py-3 inline-flex items-center gap-2">
            Deploy your first bot free
            <ChevronRight className="w-4 h-4" />
          </Link>
          <a href="https://docs.botforge.io" className="btn-secondary text-base px-8 py-3">
            Read the docs
          </a>
        </div>

        {/* Code preview */}
        <div className="mt-16 max-w-2xl mx-auto bg-surface-1 border border-surface-3 rounded-xl overflow-hidden text-left">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-surface-3 bg-surface-2">
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
            <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
            <div className="w-3 h-3 rounded-full bg-green-500"></div>
            <span className="text-xs text-slate-500 ml-2 font-mono">Deploy log</span>
          </div>
          <div className="p-4 font-mono text-xs space-y-1 text-slate-300">
            <div className="text-brand-400">▸ Uploading source archive... <span className="text-green-400">done</span></div>
            <div className="text-brand-400">▸ Extracting archive... <span className="text-green-400">done</span></div>
            <div className="text-brand-400">▸ Installing npm dependencies... <span className="text-green-400">done</span></div>
            <div className="text-brand-400">▸ Building container... <span className="text-green-400">done</span></div>
            <div className="text-brand-400">▸ Deploying to Kubernetes... <span className="text-green-400">done</span></div>
            <div className="text-green-400 font-bold">✓ Bot is online! Uptime: 0d 0h 0m</div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-6xl mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-center mb-12">Everything your bot needs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card p-6 hover:border-surface-4 transition-colors">
              <div className="w-10 h-10 rounded-lg bg-brand-950 border border-brand-800 flex items-center justify-center mb-4">
                <Icon className="w-5 h-5 text-brand-400" />
              </div>
              <h3 className="font-semibold mb-2">{title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-6xl mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-center mb-4">Simple pricing</h2>
        <p className="text-center text-slate-400 mb-12">Start free, upgrade when you need more.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan) => (
            <div key={plan.id} className={`card p-6 flex flex-col relative ${plan.highlight ? 'border-brand-600 ring-1 ring-brand-600' : ''}`}>
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                  MOST POPULAR
                </div>
              )}
              <div className="mb-4">
                <h3 className="font-bold text-lg">{plan.name}</h3>
                <div className="mt-2">
                  <span className="text-3xl font-bold">{plan.price}</span>
                  <span className="text-slate-400 text-sm">{plan.period}</span>
                </div>
              </div>
              <ul className="space-y-2 flex-1 mb-6">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-2 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-accent-green flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href={plan.href}
                className={plan.highlight ? 'btn-primary text-center text-sm' : 'btn-secondary text-center text-sm'}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-surface-3 py-12 text-center text-sm text-slate-500">
        <div className="flex items-center justify-center gap-2 mb-4 font-bold text-slate-300">
          <Bot className="w-4 h-4 text-brand-400" />
          BotForge
        </div>
        <div className="flex justify-center gap-6 mb-4">
          <a href="https://docs.botforge.io" className="hover:text-slate-300">Docs</a>
          <a href="/status" className="hover:text-slate-300">Status</a>
          <a href="https://discord.gg/botforge" className="hover:text-slate-300">Discord</a>
          <a href="/privacy" className="hover:text-slate-300">Privacy</a>
          <a href="/terms" className="hover:text-slate-300">Terms</a>
        </div>
        <p>© {new Date().getFullYear()} BotForge. All rights reserved.</p>
      </footer>
    </div>
  );
}
