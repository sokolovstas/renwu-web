import { escape } from './string';

describe('escape', () => {
  it('preserves both kinds of quotation marks when rendering text as HTML', () => {
    const source = `O'Brien & "Al" <VIDEO>`;
    const container = document.createElement('span');
    container.innerHTML = escape(source);
    expect(container.textContent).toBe(source);
    expect(container.childElementCount).toBe(0);
  });
});
