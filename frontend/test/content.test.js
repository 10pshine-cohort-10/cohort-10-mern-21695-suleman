import { editorHtml, noteText, richPrefix } from '../src/lib/noteContent';

test('keeps literal tags in older notes and preserves line breaks', () => {
  const plain = '<b>example</b>\r\nA & B';
  expect(noteText(plain)).toBe(plain);
  expect(editorHtml(plain)).toBe('<p>&lt;b&gt;example&lt;/b&gt;</p><p>A &amp; B</p>');
});

test('builds a searchable preview from visible formatted text', () => {
  const rich = richPrefix + '<h2>Lecture</h2><p>Read <strong>chapter 3</strong></p>';
  expect(noteText(rich)).toBe('Lecture\nRead chapter 3');
  expect(editorHtml(rich)).toContain('<strong>chapter 3</strong>');
});

test('strips unsafe markup while retaining web links', () => {
  const rich = richPrefix + '<p onclick="bad()">Text</p><script>bad()</script>' +
    '<a href="javascript:bad()">Unsafe</a><a href="https://example.com">Safe</a>';
  expect(editorHtml(rich)).toBe('<p>Text</p><a>Unsafe</a><a href="https://example.com">Safe</a>');
});
