const Note = require('../models/Note');

class InvalidNote extends Error {}

function validateNote(body) {
  const { title = '', content = '' } = body ?? {};
  if (typeof title !== 'string' || typeof content !== 'string') {
    throw new InvalidNote('Title and content must be text.');
  }
  if (!title.trim() && !content.trim()) {
    throw new InvalidNote('Enter a title or note content.');
  }
  if (title.trim().length > 255 || content.length > 50000) {
    throw new InvalidNote('Use up to 255 characters for the title and 50,000 for the note.');
  }
  return { title: title.trim(), content };
}

function save(userId, body, id) {
  const note = validateNote(body);
  return id ? Note.update(userId, id, note) : Note.create(userId, note);
}

module.exports = { InvalidNote, save, list: Note.list, find: Note.find, remove: Note.remove };
