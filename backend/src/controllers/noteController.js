const notes = require('../services/noteService');

function missing(res) {
  return res.status(404).json({ success: false, message: 'Note not found.' });
}

async function list(req, res) {
  res.json({ success: true, notes: await notes.list(req.userId) });
}

async function get(req, res) {
  const note = await notes.find(req.userId, req.params.id);
  if (!note) return missing(res);
  res.json({ success: true, note });
}

async function save(req, res) {
  const { id } = req.params;
  try {
    const note = await notes.save(req.userId, req.body, id);
    if (!note) return missing(res);
    res.status(id ? 200 : 201).json({ success: true, note });
  } catch (error) {
    if (!(error instanceof notes.InvalidNote)) throw error;
    return res.status(400).json({ success: false, message: error.message });
  }
}

async function remove(req, res) {
  if (!await notes.remove(req.userId, req.params.id)) return missing(res);
  res.status(204).end();
}

module.exports = { list, get, save, remove };
