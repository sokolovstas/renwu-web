import type MarkdownIt from 'markdown-it';
import MentionPlugin from './markdown_mention.plugin';

describe('Markdown mentions', () => {
  const md = new (jest.requireActual<typeof MarkdownIt>('markdown-it'))({
    html: true,
  });
  new MentionPlugin(md);

  it('keeps usernames, alternate usernames and task keys in escaped surrounding text', () => {
    const result = md.renderInline('A & @alex, @?writer_2 / #VO-17!');
    expect(result).toContain('A &amp; ');
    expect(result).toContain(
      `<a class="mention" [personalPageHref]="'alex'">@alex</a>`,
    );
    expect(result).toContain(`[personalPageHref]="'writer_2'">@?writer_2</a>`);
    expect(result).toContain(`[issueHref]="'VO-17'">#VO-17</a>!`);
  });

  it('skips HTML and Markdown links, code and email addresses', () => {
    const result = md.renderInline(
      '[**@alex**](https://example.org) <a href="/">#VO-18</a> `@text` me@example.org #VO-19',
    );
    expect(result.match(/class="mention"/g)).toHaveLength(1);
    expect(result).toContain('>#VO-19</a>');
  });
});
