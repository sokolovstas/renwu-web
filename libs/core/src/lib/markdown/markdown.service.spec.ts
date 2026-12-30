// The Angular Jest preset compiles synthetic default imports as CommonJS.
jest.mock('markdown-it', () => ({
  __esModule: true,
  default: jest.requireActual('markdown-it'),
}));
jest.mock('markdown-it-emoji', () => ({
  __esModule: true,
  default: jest.requireActual('markdown-it-emoji'),
}));

import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import {
  MarkdownMessage,
  RW_MARKDOWN_MESSAGES,
} from './markdown-message-source';
import { RwMarkdownService } from './markdown.service';

describe('RwMarkdownService', () => {
  const id = 'abcdef1234567890abcdef12';
  const href = '/message/1234567890abcdef12345678/1/' + id;

  function setup(messages?: { getMessage: jest.Mock }) {
    TestBed.configureTestingModule({
      providers: [
        RwMarkdownService,
        provideRouter([]),
        provideLocationMocks(),
        ...(messages
          ? [{ provide: RW_MARKDOWN_MESSAGES, useValue: messages }]
          : []),
      ],
    });
    const service = TestBed.inject(RwMarkdownService);
    const root = document.createElement('div');
    root.innerHTML = service.render('[message](' + href + ')');
    return { service, root };
  }

  it('renders standard Markdown, links and emoji shortcuts without globals', () => {
    const { service, root } = setup();
    expect(service.render('**Renwu**')).toContain('<strong>Renwu</strong>');
    expect(service.render(':smile: (+)')).toContain('em-smile');
    expect(service.render(':smile: (+)')).toContain('em-white_check_mark');
    expect(service.render('{code:js}\ntrue\n{code}')).toContain('language-js');
    expect(root.querySelector('a').target).toBe('_blank');
    service.prepareLinks(root, root);
    expect(root.querySelector('a').getAttribute('href')).toBe(href);
    service.cleanupLinks(root);
  });

  it('expands a local quote with its author and rendered content', () => {
    const getMessage = jest.fn().mockReturnValue(
      of({
        author: { name: '<b>Editor</b>' },
        message: '**Review**',
      }),
    );
    const { service, root } = setup({ getMessage });
    service.prepareLinks(root, root);
    expect(getMessage).toHaveBeenCalledWith(id);
    expect(root.querySelector('.quoted-message strong').textContent).toBe(
      'Review',
    );
    expect(root.querySelector('.author').textContent).toBe('<b>Editor</b>');
    expect(root.querySelector('.author b')).toBeNull();
  });

  it('does not expand external URLs or lose links to inaccessible messages', () => {
    const getMessage = jest
      .fn()
      .mockReturnValue(throwError(() => new Error('offline')));
    const { service, root } = setup({ getMessage });
    root.innerHTML += service.render(
      '[remote](https://example.org' + href + ')',
    );
    service.prepareLinks(root, root);
    expect(getMessage).toHaveBeenCalledTimes(1);
    expect(root.querySelectorAll('a')).toHaveLength(2);
  });

  it('releases pending quotes with their view and bounds nested references', () => {
    const response = new Subject<MarkdownMessage>();
    const quote = { message: '[self](' + href + ')' };
    const getMessage = jest
      .fn()
      .mockReturnValueOnce(response)
      .mockReturnValue(of(quote));
    const { service, root } = setup({ getMessage });
    service.prepareLinks(root, root);
    service.cleanupLinks(root);
    response.next(quote);
    expect(root.querySelector('.quoted-message')).toBeNull();
    service.prepareLinks(root, root);
    expect(root.querySelectorAll('.quoted-message')).toHaveLength(3);
    expect(getMessage).toHaveBeenCalledTimes(4);
  });
});
