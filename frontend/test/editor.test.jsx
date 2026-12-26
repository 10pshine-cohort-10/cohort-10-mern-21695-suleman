import { jest } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RichEditor from '../src/components/RichEditor';
import { richPrefix } from '../src/lib/noteContent';

// jsdom does not lay out the selection when ProseMirror scrolls it into view.
Range.prototype.getClientRects = () => [];
Range.prototype.getBoundingClientRect = () => new DOMRect();

test('the editor keeps literal markup in older text notes', async () => {
  render(<RichEditor initial="<strong>Example</strong>" disabled={false} onChange={jest.fn()} />);
  const editor = await screen.findByRole('textbox', { name: 'Note content' });
  expect(editor).toHaveTextContent('<strong>Example</strong>');
  expect(editor.querySelector('strong')).toBeNull();
});

test('format changes serialize into a rich note and unsafe links stay disabled', async () => {
  const change = jest.fn();
  render(<RichEditor initial="Example" disabled={false} onChange={change} />);
  fireEvent.click(await screen.findByLabelText('Heading'));
  await waitFor(() => expect(change).toHaveBeenCalledWith(
    expect.stringContaining(richPrefix + '<h2>Example</h2>')
  ));
  fireEvent.click(screen.getByLabelText('Link'));
  const input = screen.getByLabelText('Link URL');
  fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
  expect(screen.getByText('Apply')).toBeDisabled();
  fireEvent.change(input, { target: { value: 'https://example.test' } });
  expect(screen.getByText('Apply')).toBeEnabled();
  fireEvent.click(screen.getByText('Close'));
  expect(screen.queryByLabelText('Link URL')).toBeNull();
});
