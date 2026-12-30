import type MarkdownIt from 'markdown-it';
import type StateCore from 'markdown-it/lib/rules_core/state_core';
import type Token from 'markdown-it/lib/token';

const mentionPattern = /\B(?:@\??[a-z0-9_]+|#[A-Za-z0-9-]+)/g;

/** Use the tokenizer's own Token class and let markdown-it escape text and attributes. */
export default class MentionPlugin {
  constructor(md: MarkdownIt) {
    md.core.ruler.after('inline', 'mention', (state) =>
      this.parseMentions(state),
    );
  }

  parseMentions(state: StateCore): void {
    for (const block of state.tokens) {
      if (block.type !== 'inline' || !block.children) continue;

      let linkDepth = 0;
      block.children = block.children.flatMap((token) => {
        const html = token.type === 'html_inline' ? token.content : '';
        if (token.type === 'link_open' || /^<a[>\s]/i.test(html)) linkDepth++;
        if (token.type === 'link_close' || /^<\/a\s*>/i.test(html))
          linkDepth = Math.max(0, linkDepth - 1);
        return linkDepth || token.type !== 'text'
          ? [token]
          : this.mentionTokens(token, state);
      });
    }
  }

  private mentionTokens(source: Token, state: StateCore): Token[] {
    const tokens: Token[] = [];
    const appendText = (content: string, level: number) => {
      if (!content) return;
      const token = new state.Token('text', '', 0);
      token.content = content;
      token.level = level;
      tokens.push(token);
    };
    let cursor = 0;
    for (const match of source.content.matchAll(mentionPattern)) {
      const label = match[0];
      appendText(source.content.slice(cursor, match.index), source.level);
      const open = new state.Token('mention_open', 'a', 1);
      open.level = source.level;
      open.attrSet('class', 'mention');
      const directive = label.startsWith('#')
        ? 'issueHref'
        : 'personalPageHref';
      const id = label.slice(label.startsWith('@?') ? 2 : 1);
      open.attrSet(`[${directive}]`, `'${id}'`);
      tokens.push(open);
      appendText(label, source.level + 1);
      const close = new state.Token('mention_close', 'a', -1);
      close.level = source.level;
      tokens.push(close);
      cursor = match.index + label.length;
    }
    if (!tokens.length) return [source];
    appendText(source.content.slice(cursor), source.level);
    return tokens;
  }
}
