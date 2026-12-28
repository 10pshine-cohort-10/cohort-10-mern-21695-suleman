import { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Underline, Unlink } from 'lucide-react';
import { editorHtml, richPrefix } from '../lib/noteContent';

interface Props {
  initial: string;
  disabled: boolean;
  onChange: (content: string) => void;
}

export default function RichEditor({ initial, disabled, onChange }: Readonly<Props>) {
  const [url, setUrl] = useState<string | null>(null);
  const [html] = useState(() => editorHtml(initial));
  const editor = useEditor({
    extensions: [StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: false, isAllowedUri: value => /^https?:\/\//i.test(value) },
    })],
    content: html,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        role: 'textbox', 'aria-label': 'Note content', 'aria-multiline': 'true',
        class: 'note-body h-[min(35vh,320px)] overflow-y-auto py-4 outline-none break-words',
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getText().trim() ? richPrefix + editor.getHTML() : ''),
  });

  useEffect(() => { editor?.setEditable(!disabled, false); }, [disabled, editor]);
  if (!editor) return null;

  const tools = [
    { name: 'Bold', icon: Bold, mark: 'bold', run: () => editor.chain().focus().toggleBold().run() },
    { name: 'Italic', icon: Italic, mark: 'italic', run: () => editor.chain().focus().toggleItalic().run() },
    { name: 'Underline', icon: Underline, mark: 'underline', run: () => editor.chain().focus().toggleUnderline().run() },
    { name: 'Heading', icon: Heading2, mark: 'heading', run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { name: 'Bullet list', icon: List, mark: 'bulletList', run: () => editor.chain().focus().toggleBulletList().run() },
    { name: 'Numbered list', icon: ListOrdered, mark: 'orderedList', run: () => editor.chain().focus().toggleOrderedList().run() },
    { name: 'Link', icon: Link2, mark: 'link', run: () => setUrl(editor.getAttributes('link').href ?? '') },
  ];

  function applyLink() {
    const href = url?.trim();
    if (!href || !/^https?:\/\//i.test(href) || !URL.canParse(href)) return;
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    setUrl(null);
  }

  return (
    <>
      <div className="flex flex-wrap gap-1 border-y border-white/10 py-2">
        {tools.map(({ name, icon: Icon, mark, run }) => (
          <button key={name} type="button" title={name} aria-label={name} aria-pressed={editor.isActive(mark)}
            disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={run}
            className="rounded-md p-2 text-white/75 hover:bg-white/10 aria-pressed:bg-[#433b79] aria-pressed:text-white">
            <Icon size={16} />
          </button>
        ))}
        {editor.isActive('link') && (
          <button type="button" className="p-2" aria-label="Remove link" disabled={disabled}
            onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setUrl(null); }}>
            <Unlink size={16} />
          </button>
        )}
      </div>
      {url !== null && (
        <div className="flex gap-2 pt-2 text-sm">
          <input autoFocus type="url" aria-label="Link URL" placeholder="https://example.com"
            value={url} onChange={e => setUrl(e.target.value)} className="min-w-0 flex-1 rounded bg-white/10 p-2"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } }} />
          <button type="button" disabled={!/^https?:\/\//i.test(url.trim()) || !URL.canParse(url.trim())}
            onClick={applyLink} className="text-[#b9afff] disabled:opacity-40">Apply</button>
          <button type="button" onClick={() => setUrl(null)}>Close</button>
        </div>
      )}
      <EditorContent editor={editor} />
    </>
  );
}
