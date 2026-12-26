import DOMPurify from 'dompurify';

// Only marked notes contain HTML. Earlier notes may contain literal tags.
export const richPrefix = '<!--noteflow:rich-v1-->';

function clean(content: string) {
  return DOMPurify.sanitize(content.slice(richPrefix.length), {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 's', 'u', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'blockquote', 'pre', 'code', 'hr'],
    ALLOWED_ATTR: ['href', 'start'],
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
    RETURN_DOM_FRAGMENT: true,
  }) ?? document.createDocumentFragment();
}

export function editorHtml(content: string) {
  const container = document.createElement('div');
  if (content.startsWith(richPrefix)) {
    container.append(clean(content));
  } else {
    for (const line of content.split(/\r?\n/)) {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      container.append(paragraph);
    }
  }
  return container.innerHTML;
}

export function noteText(content: string) {
  if (!content.startsWith(richPrefix)) return content;
  const fragment = clean(content);
  fragment.querySelectorAll('p, br, h1, h2, h3, pre').forEach(node => node.after('\n'));
  return fragment.textContent?.trim() ?? '';
}
