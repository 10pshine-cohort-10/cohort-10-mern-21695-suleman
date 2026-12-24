import { useState } from 'react';
import { FileText, LogOut, NotebookPen } from 'lucide-react';
import { authApi, type AuthUser } from '../lib/authApi';

interface DashboardPageProps {
  user: AuthUser;
  onLogout: () => void;
}

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');

  async function logout() {
    setLoggingOut(true);
    setError('');
    try {
      await authApi.logout();
      onLogout();
    } catch {
      setError('Couldn’t log out. Check your connection and try again.');
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3 text-xl font-bold tracking-tight">
            <FileText className="size-9 rounded-xl bg-[#7061f5] p-2" aria-hidden />
            Noteflow
          </div>
          <button
            onClick={logout}
            disabled={loggingOut}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-60"
          >
            <LogOut size={16} aria-hidden />
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-12">
        {error && <p role="alert" className="mb-6 text-red-300">{error}</p>}
        <h1 className="text-3xl font-semibold tracking-tight">My notes</h1>
        <p className="mt-2 text-sm break-all text-white/65">
          {name && <span className="mr-2 text-white">{name}</span>}
          {user.email}
        </p>
        <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] py-24 text-white/70">
          <NotebookPen size={36} className="text-[#9B8FFF]" aria-hidden />
          <p>Your notes will appear here.</p>
        </div>
      </main>
    </div>
  );
}
