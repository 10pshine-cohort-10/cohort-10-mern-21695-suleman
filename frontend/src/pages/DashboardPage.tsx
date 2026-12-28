import { useEffect, useMemo, useState } from 'react';
import { noteText } from '../lib/noteContent';
import { FileText, Files, LayoutGrid, List, LogOut, NotebookPen, Plus, Trash2, UserRound } from 'lucide-react';
import { authApi, AuthError, type AuthUser } from '../lib/authApi';
import { notesApi, type Note } from '../lib/notesApi';
import { NoteDialog, type NoteAction } from '../components/NoteDialog';

interface DashboardPageProps {
  user: AuthUser;
  onLogout: () => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function DashboardPage({ user, onLogout }: Readonly<DashboardPageProps>) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [profile, setProfile] = useState(false);
  const [compact, setCompact] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [weekStart, setWeekStart] = useState(0);
  const previews = useMemo(() => notes.map(note => ({
    note, preview: noteText(note.content),
  })), [notes]);
  const search = query.trim().toLowerCase();
  const visible = previews.filter(({ note, preview }) => {
    if (filter === 'untitled' && note.title) return false;
    if (filter === 'week' && Date.parse(note.updatedAt) < weekStart) return false;
    return note.title.toLowerCase().includes(search) || preview.toLowerCase().includes(search);
  });

  function resetFilters() {
    setQuery('');
    setFilter('all');
  }
  const [action, setAction] = useState<NoteAction | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;
  const initials = (user.firstName[0] || user.email[0]) + (user.lastName[0] || '');

  useEffect(() => {
    if (status !== 'loading') return;
    const controller = new AbortController();
    notesApi.list(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setNotes(result.notes);
      setStatus('ready');
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err instanceof AuthError && err.status === 401) return onLogout();
      setStatus('error');
    });
    return () => controller.abort();
  }, [status, onLogout]);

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

  const navigation = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-white/5 aria-pressed:bg-[#7c6fff]/15 aria-pressed:text-[#b7acff]';
  return (
    <div className="min-h-screen bg-[#0d0d13] md:flex [&_button]:cursor-pointer [&_button:disabled]:cursor-default">
      <aside className="flex flex-col gap-5 border-b border-white/10 bg-[#121219] p-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:gap-10 md:border-r md:border-b-0 md:py-8">
        <div className="flex items-center gap-3 px-2 text-xl font-bold tracking-tight">
          <FileText className="size-9 rounded-xl bg-[#7061f5] p-2" aria-hidden />
          Noteflow
        </div>
        <nav aria-label="Workspace" className="flex gap-1 text-white/70 md:flex-col">
          <button className={navigation} aria-pressed={!profile} onClick={() => setProfile(false)}>
            <Files size={18} /> My notes
          </button>
          <button className={navigation} aria-pressed={profile} onClick={() => setProfile(true)}>
            <UserRound size={18} /> Profile
          </button>
        </nav>
        <div className="mt-auto hidden items-center gap-3 border-t border-white/10 px-2 pt-5 md:flex">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#363057] text-sm font-semibold text-[#cec7ff]">{initials.toUpperCase()}</span>
          <div className="min-w-0 text-sm"><p className="truncate">{name}</p><p className="truncate text-xs text-white/55">{user.email}</p></div>
        </div>
        <button onClick={logout} disabled={loggingOut}
          className="absolute top-4 right-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/65 hover:bg-white/5 md:static md:-mt-7">
          <LogOut size={16} /> {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-7xl p-5 md:px-10 md:py-12 lg:px-14">
        {error && <p role="alert" className="mb-6 text-red-300">{error}</p>}
        {profile ? (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">Profile</h1>
            <dl className="mt-8 max-w-xl divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#16161f] px-6">
              <div className="py-5"><dt className="mb-1 text-sm text-white/60">Name</dt><dd className="break-words">{name}</dd></div>
              <div className="py-5"><dt className="mb-1 text-sm text-white/60">Email</dt><dd className="break-all">{user.email}</dd></div>
            </dl>
          </section>
        ) : (
          <>
            <header className="flex items-center justify-between gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My notes</h1>
              <button onClick={() => setAction({ kind: 'edit' })} disabled={status !== 'ready'}
                className="flex items-center gap-2 rounded-xl bg-[#6857e7] px-4 py-2.5 text-sm font-semibold hover:bg-[#7767f0] disabled:opacity-50">
                <Plus size={18} /> New note
              </button>
            </header>
            {status === 'loading' && <output className="block mt-10">Loading notes…</output>}
            {status === 'error' && (
              <div className="mt-10" role="alert"><span>Couldn’t load your notes.</span>
                <button className="ml-3 text-[#b7acff] underline" onClick={() => setStatus('loading')}>Try again</button>
              </div>
            )}
            {status === 'ready' && !notes.length && (
              <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-white/15 py-24 text-center">
                <NotebookPen size={38} className="mb-5 text-[#a79aff]" />
                <h2 className="text-lg font-medium">No notes yet</h2>
                <p className="mt-2 text-sm text-white/60">Select New note to start writing.</p>
              </div>
            )}
            {notes.length > 0 && (
              <>
                <div className="mt-8 mb-4 flex flex-wrap items-center gap-3 text-sm text-white/75">
                  <input type="search" aria-label="Search notes" placeholder="Search titles and content"
                    className="min-w-0 basis-full rounded-lg border border-white/15 bg-[#171720] px-3 py-2.5 sm:flex-1"
                    value={query} onChange={e => setQuery(e.target.value)} />
                  <select aria-label="Filter notes" className="mr-auto rounded-lg border border-white/15 bg-[#171720] px-3 py-2.5"
                    value={filter} onChange={e => {
                      setWeekStart(Date.now() - 7 * 86400000);
                      setFilter(e.target.value);
                    }}>
                    <option value="all">All notes</option>
                    <option value="week">Last 7 days</option>
                    <option value="untitled">Untitled</option>
                  </select>
                  <div className="flex gap-1 rounded-lg border border-white/10 p-1">
                    <button className="rounded p-1.5 aria-pressed:bg-white/10 aria-pressed:text-white" aria-label="Grid view" aria-pressed={!compact} onClick={() => setCompact(false)}><LayoutGrid size={16} /></button>
                    <button className="rounded p-1.5 aria-pressed:bg-white/10 aria-pressed:text-white" aria-label="List view" aria-pressed={compact} onClick={() => setCompact(true)}><List size={16} /></button>
                  </div>
                </div>
                <ul className={compact ? 'grid gap-2' : 'grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3'}>
                  {visible.map(({ note, preview }) => (
                    <li key={note.id} className="relative min-w-0 rounded-2xl border border-white/10 bg-[#171720] transition-colors hover:border-[#887af4]/60">
                      <button className="flex w-full flex-col gap-3 rounded-2xl p-5 text-left"
                        onClick={() => setAction({ kind: 'edit', note })}>
                        <span className="w-full truncate pr-9 text-lg font-semibold">{note.title || 'Untitled'}</span>
                        <span className={`w-full text-sm leading-6 break-words whitespace-pre-wrap text-white/65 ${compact ? 'line-clamp-1' : 'line-clamp-3 h-18'}`}>{preview}</span>
                        <time dateTime={note.updatedAt} className="mt-2 text-xs text-white/50">{dateFormat.format(new Date(note.updatedAt))}</time>
                      </button>
                      <button aria-label={'Delete ' + (note.title || 'Untitled')} onClick={() => setAction({ kind: 'delete', note })}
                        className="absolute top-4 right-3 rounded-lg p-2 text-white/50 hover:bg-red-400/10 hover:text-red-300"><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
                {!visible.length && (
                  <p className="py-12 text-center"><output>No matching notes.</output>
                    <button className="ml-2 text-[#b7acff] underline" onClick={resetFilters}>Clear filters</button>
                  </p>
                )}
              </>
            )}
          </>
        )}
      </main>
      {action && (
        <NoteDialog action={action} onClose={refresh => {
          setAction(null);
          if (refresh) setStatus('loading');
        }} onExpired={onLogout}
          onSaved={(saved, refresh) => {
            if (refresh) setStatus('loading');
            resetFilters();
            setNotes(current => [saved, ...current.filter(note => note.id !== saved.id)]);
            setAction(null);
          }}
          onDeleted={id => {
            setNotes(current => current.filter(note => note.id !== id));
            setAction(null);
          }}
        />
      )}
    </div>
  );
}
