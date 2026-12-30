// markdown-it requires the constructor directly, our plugin imports its default.
jest.mock('markdown-it/lib/token', () => {
  const Token = jest.requireActual('markdown-it/lib/token');
  return class extends Token {
    static default = this;
  };
});

jest.mock('markdown-it', () => ({
  __esModule: true,
  default: jest.requireActual('markdown-it'),
}));

jest.mock('markdown-it-emoji', () => ({
  __esModule: true,
  default: jest.fn(),
}));

import { provideLocationMocks } from '@angular/common/testing';
import { inject, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwMarkdownService } from './markdown.service';

describe('RwMarkdownService', () => {
  beforeEach(() => {
    (globalThis as { emojies_defs?: Record<string, unknown> }).emojies_defs =
      {};
    TestBed.configureTestingModule({
      providers: [RwMarkdownService, provideRouter([]), provideLocationMocks()],
    });
  });

  it('renders Markdown with the same tokenizer used in the editor', inject(
    [RwMarkdownService],
    (service: RwMarkdownService) => {
      expect(service.render('**Renwu**')).toContain('<strong>Renwu</strong>');
    },
  ));
});
