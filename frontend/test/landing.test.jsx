import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { Navbar } from '../src/components/Navbar';
import { Footer } from '../src/components/Footer';
import { Ticker } from '../src/components/Ticker';
import { Hero } from '../src/components/Hero';

afterEach(() => jest.restoreAllMocks());

test('navigation opens login and signup and supports keyboard search', () => {
  const open = jest.fn();
  render(<Navbar onOpenAuth={open} />);
  fireEvent.click(screen.getByText('Login'));
  expect(open).toHaveBeenCalledWith('login');
  fireEvent.click(screen.getByText('Get Started'));
  expect(open).toHaveBeenCalledWith('signup');
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const search = screen.getByPlaceholderText(/Search notes, features/);
  fireEvent.change(search, { target: { value: 'machine' } });
  expect(screen.getByText('Machine Learning Revision')).toBeInTheDocument();
  expect(screen.queryByText('Interactive Connected Notes')).toBeNull();
});

test('the mobile navigation exposes the registration action', () => {
  const open = jest.fn();
  render(<Navbar onOpenAuth={open} />);
  fireEvent.click(screen.getByLabelText('Toggle menu'));
  fireEvent.click(screen.getByText('Get Started Free'));
  expect(open).toHaveBeenCalledWith('signup');
});

test('the landing animation releases its frame when the page is unmounted', () => {
  const context = {
    clearRect: jest.fn(), fillRect: jest.fn(),
    createRadialGradient: () => ({ addColorStop: jest.fn() }),
  };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  const cancel = jest.spyOn(window, 'cancelAnimationFrame');
  const { unmount, container } = render(<Hero />);
  const section = container.querySelector('section');
  jest.spyOn(section, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 600 });
  const remove = jest.spyOn(section, 'removeEventListener');
  fireEvent.mouseMove(section, { clientX: 100, clientY: 200 });
  fireEvent.mouseLeave(section);
  expect(context.fillRect).toHaveBeenCalled();
  fireEvent.resize(window);
  unmount();
  expect(cancel).toHaveBeenCalled();
  expect(remove).toHaveBeenCalledWith('mousemove', expect.any(Function));
  expect(remove).toHaveBeenCalledWith('mouseleave', expect.any(Function));
});

test('footer navigation uses real destinations and opens signup', () => {
  const open = jest.fn();
  render(<Footer onOpenAuth={open} />);
  for (const link of screen.getAllByRole('link')) {
    expect(link.getAttribute('href')).toMatch(/^(?:\/|#(?:about|features|how-it-works)|https:\/\/github\.com\/.+)$/);
  }
  fireEvent.click(screen.getByText('App Workspace'));
  expect(open).toHaveBeenCalledWith('signup');
});

test('the ticker repeats its messages for a continuous scroll', () => {
  render(<Ticker />);
  expect(screen.getAllByText('Instant capture')).toHaveLength(4);
});
