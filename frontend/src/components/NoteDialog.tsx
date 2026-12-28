import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { notesApi, type Note } from '../lib/notesApi';
import { AuthError } from '../lib/authApi';

const RichEditor = lazy(() => import('./RichEditor'));

export type NoteAction = { kind: 'edit'; note?: Note } | { kind: 'delete'; note: Note };

interface Props {
  action: NoteAction;
  onClose: (refresh?: boolean) => void;
  onSaved: (note: Note, refresh?: boolean) => void;
  onDeleted: (id: string) => void;
  onExpired: () => void;
}

export function NoteDialog({ action, onClose, onSaved, onDeleted, onExpired }: Readonly<Props>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(action.note?.title ?? '');
  const [content, setContent] = useState(action.note?.content ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const deleting = action.kind === 'delete';

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  function close() {
    if (conflict) onClose(true);
    else onClose();
  }

  function handleFailure(err: unknown) {
    if (err instanceof AuthError && err.status === 401) return onExpired();
    if (!deleting && err instanceof AuthError && [404, 409].includes(err.status)) setConflict(true);
    setError(err instanceof AuthError ? err.message : 'Connection lost. Please try again.');
    setBusy(false);
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (action.kind === 'delete') {
        await notesApi.remove(action.note.id);
        onDeleted(action.note.id);
      } else {
        const result = conflict
          ? await notesApi.save({ title, content })
          : await notesApi.save({ title, content, updatedAt: action.note?.updatedAt }, action.note?.id);
        if (conflict) onSaved(result.note, true);
        else onSaved(result.note);
      }
    } catch (err) {
      handleFailure(err);
    }
  }

  const editHeading = action.note ? 'Edit note' : 'New note';
  const saveLabel = conflict ? 'Save as copy' : 'Save';
  const actionLabel = deleting ? 'Delete' : saveLabel;

  return (
    <dialog ref={dialog} aria-labelledby="dialog-heading"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}
      className="m-auto w-[92vw] max-w-xl rounded-2xl border border-white/15 bg-[#181820] text-white shadow-2xl backdrop:bg-black/70">
      <form onSubmit={submit} className="space-y-5 p-6">
        <div className="flex items-center justify-between">
          <h2 id="dialog-heading" className="text-xl font-semibold">
            {deleting ? 'Delete note?' : editHeading}
          </h2>
          <button type="button" disabled={busy} aria-label="Close" onClick={close}><X size={19} /></button>
        </div>
        {deleting ? (
          <p className="break-words text-white/75">“{title || 'Untitled'}” will be permanently deleted.</p>
        ) : (
          <div className="rounded-xl border border-white/10 bg-black/20 px-4 focus-within:border-[#9B8FFF]">
            <input aria-label="Title" maxLength={255} value={title} placeholder="Title" disabled={busy}
              onChange={e => setTitle(e.target.value)} className="w-full py-4 text-xl font-semibold outline-none" />
            <Suspense fallback={<output>Loading editor…</output>}>
              <RichEditor initial={action.note?.content ?? ''} disabled={busy} onChange={setContent} />
            </Suspense>
          </div>
        )}
        {!deleting && content.length > 50000 && <p role="alert">Shorten the note to fit 50,000 characters including formatting.</p>}
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <div className="flex justify-end gap-3 text-sm font-medium">
          <button type="button" disabled={busy} onClick={close} className="rounded-lg px-4 py-2 hover:bg-white/5">Cancel</button>
          <button disabled={busy || (!deleting && (content.length > 50000 || (!title.trim() && !content.trim())))}
            className={`rounded-lg px-5 py-2 disabled:opacity-50 ${deleting ? 'bg-red-600' : 'bg-[#6857e7]'}`}>
            {busy ? 'Working…' : actionLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
