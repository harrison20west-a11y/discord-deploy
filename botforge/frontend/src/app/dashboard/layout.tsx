'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bot, LayoutDashboard, Settings, CreditCard, Bell, LogOut, ChevronDown, Shield } from 'lucide-react';
import { useAuthStore } from '../../store/auth';
import { clsx } from 'clsx';

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/bots', label: 'My Bots', icon: Bot },
  { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
  { href: '/dashboard/alerts', label: 'Alerts', icon: Bell },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loadUser, logout, loading } = useAuthStore();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    loadUser().then(() => {
      const u = useAuthStore.getState().user;
      if (!u) router.push('/login');
    });
  }, []);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface flex">
      {/* Sidebar */}
      <aside className="w-60 border-r border-surface-3 bg-surface-1 flex flex-col fixed h-full z-20">
        {/* Logo */}
        <div className="p-4 border-b border-surface-3">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-lg">
            <Bot className="text-brand-400 w-5 h-5" />
            <span>BotForge</span>
          </Link>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-3 space-y-0.5">
          {NAV.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                  active
                    ? 'bg-brand-600/20 text-brand-300 border border-brand-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-surface-3'
                )}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}

          {/* Admin/Owner links */}
          {(user.role === 'admin' || user.role === 'owner') && (
            <div className="pt-3 mt-3 border-t border-surface-3">
              <Link
                href="/admin"
                className={clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                  pathname.startsWith('/admin')
                    ? 'bg-purple-600/20 text-purple-300 border border-purple-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-surface-3'
                )}
              >
                <Shield className="w-4 h-4" />
                {user.role === 'owner' ? 'Owner Panel' : 'Admin Panel'}
              </Link>
            </div>
          )}
        </nav>

        {/* User */}
        <div className="p-3 border-t border-surface-3">
          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-brand-700 flex items-center justify-center text-sm font-bold flex-shrink-0">
                {user.username[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{user.username}</div>
                <div className="text-xs text-slate-500 capitalize">{user.tier} plan</div>
              </div>
            </div>
            <button onClick={logout} className="text-slate-500 hover:text-slate-300 transition-colors p-1">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="ml-60 flex-1 min-h-screen">
        {children}
      </main>
    </div>
  );
}
