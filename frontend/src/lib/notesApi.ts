import { request } from './authApi';

export interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export const notesApi = {
  list: (signal: AbortSignal) => request<{ notes: Note[] }>('/notes', { signal }),
  save: (body: Pick<Note, 'title' | 'content'> & { updatedAt?: string }, id?: string) =>
    request<{ note: Note }>(id ? '/notes/' + id : '/notes', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    }),
  remove: (id: string) => request<void>('/notes/' + id, { method: 'DELETE' }),
};
