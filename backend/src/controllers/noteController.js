const notes = require('../services/noteService');
const { NoteConflict } = require('../models/Note');
const { ApiError } = require('../middleware/errors');

function record(req, event, noteId) {
  req.log.info({ event, userId: req.userId, noteId }, 'Note activity');
}

async function list(req, res) {
  const result = await notes.list(req.userId);
  record(req, 'notes.listed');
  res.json({ success: true, notes: result });
}

async function get(req, res) {
  const note = await notes.find(req.userId, req.params.id);
  if (!note) throw new ApiError(404, 'Note not found.');
  record(req, 'notes.read', note.id);
  res.json({ success: true, note });
}

async function save(req, res) {
  const { id } = req.params;
  const note = await notes.save(req.userId, req.body, id).catch(error => {
    if (error instanceof NoteConflict) {
      throw new ApiError(409, 'This note changed elsewhere. Save your draft as a copy or reopen the latest version.');
    }
    throw error;
  });
  if (!note) throw new ApiError(404, 'Note not found.');
  record(req, id ? 'notes.updated' : 'notes.created', note.id);
  res.status(id ? 200 : 201).json({ success: true, note });
}

async function remove(req, res) {
  if (!await notes.remove(req.userId, req.params.id)) throw new ApiError(404, 'Note not found.');
  record(req, 'notes.deleted', req.params.id);
  res.status(204).end();
}

module.exports = { list, get, save, remove };
