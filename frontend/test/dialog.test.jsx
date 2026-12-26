import { jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { notesApi } from '../src/lib/notesApi';
import { NoteDialog } from '../src/components/NoteDialog';

const note = { id: '4', title: 'Review', content: 'Read chapter two' };

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

afterEach(() => jest.restoreAllMocks());

function openDialog(action) {
  const callbacks = { onClose: jest.fn(), onSaved: jest.fn(), onDeleted: jest.fn(), onExpired: jest.fn() };
  render(<NoteDialog action={action} {...callbacks} />);
  return callbacks;
}

test('cancel leaves the original note intact', () => {
  jest.spyOn(notesApi, 'remove');
  const { onClose } = openDialog({ kind: 'delete', note });
  fireEvent.click(screen.getByText('Cancel'));
  expect(onClose).toHaveBeenCalled();
  expect(notesApi.remove).not.toHaveBeenCalled();
});

test('a deletion only updates the list after the server confirms it', async () => {
  jest.spyOn(notesApi, 'remove').mockRejectedValueOnce(new Error('Offline')).mockResolvedValue(undefined);
  const { onDeleted } = openDialog({ kind: 'delete', note });
  fireEvent.click(screen.getByText('Delete'));
  await screen.findByRole('alert');
  expect(onDeleted).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Delete'));
  await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(note.id));
});

test('editing the title preserves existing content', async () => {
  const saved = { ...note, title: 'Updated' };
  jest.spyOn(notesApi, 'save').mockResolvedValue({ note: saved });
  const { onSaved } = openDialog({ kind: 'edit', note });
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: saved.title } });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  expect(notesApi.save).toHaveBeenCalledWith({ title: saved.title, content: note.content }, note.id);
});
