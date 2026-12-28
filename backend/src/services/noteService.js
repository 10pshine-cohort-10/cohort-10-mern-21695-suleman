const Note = require('../models/Note');
const { Parser } = require('htmlparser2');

function visibleText(content) {
  const prefix = '<!--noteflow:rich-v1-->';
  if (!content.startsWith(prefix)) return content.trim();
  let text = '';
  const hidden = new Set(['script', 'style', 'template', 'iframe', 'svg', 'math', 'noscript', 'head']);
  let depth = 0;
  const parser = new Parser({
    onopentag(name) { if (hidden.has(name)) depth++; },
    onclosetag(name) { if (hidden.has(name)) depth--; },
    ontext(value) { if (!depth) text += value; },
  });
  parser.end(content.slice(prefix.length));
  return text.replaceAll(/[\s\u200B-\u200D\uFEFF]/gu, '');
}

class InvalidNote extends Error {}

function validateNote(body) {
  const { title = '', content = '' } = body ?? {};
  if (typeof title !== 'string' || typeof content !== 'string') {
    throw new InvalidNote('Title and content must be text.');
  }
  if (title.trim().length > 255 || content.length > 50000) {
    throw new InvalidNote('Use up to 255 characters for the title and 50,000 for the note.');
  }
  if (!title.trim() && !visibleText(content)) {
    throw new InvalidNote('Enter a title or note content.');
  }
  return { title: title.trim(), content };
}

function save(userId, body, id) {
  const note = validateNote(body);
  if (!id) return Note.create(userId, note);
  return Note.update(userId, id, { ...note, updatedAt: body.updatedAt });
}

module.exports = { InvalidNote, save, list: Note.list, find: Note.find, remove: Note.remove };
