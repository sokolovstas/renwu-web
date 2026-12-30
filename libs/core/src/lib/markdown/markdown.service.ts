import { Injectable, SecurityContext, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { RwModalService } from '@renwu/components';
import MarkdownIt from 'markdown-it';
import markdownitEmoji from 'markdown-it-emoji';
import { EMPTY, Subscription, catchError, fromEvent, take } from 'rxjs';
import { ImageViewerComponent } from '../image-viewer/image-viewer.component';
import { RwUserService } from '../user/user.service';
import { RW_MARKDOWN_MESSAGES } from './markdown-message-source';
import MentionPlugin from './markdown_mention.plugin';
import { stripAgentFrontMatter } from './strip-agent-frontmatter';

@Injectable({ providedIn: 'root' })
export class RwMarkdownService {
  private readonly router = inject(Router);
  private readonly messages = inject(RW_MARKDOWN_MESSAGES, { optional: true });
  private readonly modalService = inject(RwModalService);
  private readonly userService = inject(RwUserService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly subscriptions = new Map<unknown, Subscription>();

  readonly markdown = new MarkdownIt({
    linkify: true,
    breaks: true,
    html: true,
  });
  readonly mdPlugin = new MentionPlugin(this.markdown);

  constructor() {
    this.markdown.use(markdownitEmoji, {
      shortcuts: {
        white_check_mark: ['(+)'],
        large_blue_circle: ['(=)'],
        red_circle: ['(-)'],
        white_circle: ['( )'],
        exclamation: ['(!)'],
        question: ['(?)'],
        information_source: ['(i)'],
      },
    });

    const rules = this.markdown.renderer.rules;
    const renderLink = rules['link_open'];
    rules['link_open'] = (tokens, idx, options, env, renderer) => {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
      return renderLink
        ? renderLink(tokens, idx, options, env, renderer)
        : renderer.renderToken(tokens, idx, options);
    };
    rules['emoji'] = (tokens, idx) =>
      `<i class="em em-${tokens[idx].markup}"></i>`;
  }

  render(text: string): string {
    if (!text) {
      return '';
    }
    text = stripAgentFrontMatter(text);
    // Jira table
    text = text.replace(
      /^(\|\|)+((.|[\s\S])*?)(\|\|)+(.?)+$/gm,
      function (p1: string) {
        p1 = p1.replace(/\n/g, '');
        p1 = p1.replace(/\r/g, '');
        p1 = p1.replace(/\|\|/g, '|');
        p1 = p1 + '\n' + p1.replace(/[^|]/g, '-');
        return p1;
      },
    );
    // Code block
    text = text.replace(/\{code:(.*?)\}/g, '```$1');
    text = text.replace(/\{code\}/g, '```');
    return this.markdown.render(text);
  }
  openPersonalPage(username: string): void {
    void this.router.navigate([{ outlets: { section: ['user', username] } }]);
  }

  prepareLinks(element: HTMLElement, caller: unknown, depth = 0): void {
    this.cleanupLinks(caller);
    const subscriptions = new Subscription();
    this.subscriptions.set(caller, subscriptions);
    this.attachLinks(element, subscriptions, depth);
  }

  private attachLinks(
    element: HTMLElement,
    subscriptions: Subscription,
    depth: number,
  ): void {
    for (const link of Array.from(element.querySelectorAll('a:not([skip])'))) {
      if (!(link instanceof HTMLAnchorElement)) continue;
      subscriptions.add(
        fromEvent(link, 'mouseup', { capture: true }).subscribe((event) =>
          event.stopImmediatePropagation(),
        ),
      );

      if (
        link.classList.contains('mention') &&
        link.textContent.startsWith('@')
      ) {
        const username = link.textContent.replace(/^@\??/, '');
        const user = this.userService.getUserByUsername(username);
        if (user) {
          link.textContent =
            this.userService.getDisplayName(user) || link.textContent;
          subscriptions.add(
            fromEvent(link, 'click').subscribe(() =>
              this.openPersonalPage(user.username),
            ),
          );
        }
        continue;
      }

      // Only expand local message links. Plain links still work without the messaging feature.
      if (!this.messages || depth >= 3 || link.origin !== location.origin)
        continue;
      const match = /\/message\/[a-f0-9]{24}\/\d+\/([a-f0-9]{24})\/?$/i.exec(
        link.pathname,
      );
      if (!match) continue;
      subscriptions.add(
        this.messages
          .getMessage(match[1])
          .pipe(
            take(1),
            catchError(() => EMPTY),
          )
          .subscribe((message) => {
            if (!message || !element.contains(link)) return;
            const quote = document.createElement('blockquote');
            quote.className = 'quoted-message';
            const author = document.createElement('a');
            author.className = 'author';
            author.href = link.href;
            author.textContent =
              message.author?.name ||
              this.userService.getDisplayName(message.author) ||
              link.textContent;
            const body = document.createElement('div');
            body.innerHTML =
              this.sanitizer.sanitize(
                SecurityContext.HTML,
                this.render(message.message),
              ) ?? '';
            this.attachLinks(body, subscriptions, depth + 1);
            quote.append(author, body);
            link.replaceWith(quote);
          }),
      );
    }

    for (const image of Array.from(element.querySelectorAll('img'))) {
      subscriptions.add(
        fromEvent(image, 'click').subscribe(() => {
          const src = image.getAttribute('src');
          this.modalService.add(
            ImageViewerComponent,
            {
              currentIndex: 0,
              images: [{ href: src, href_file_name: src, id: '', url: '' }],
            },
            'overlay',
          );
        }),
      );
    }
  }

  cleanupLinks(caller: unknown): void {
    this.subscriptions.get(caller)?.unsubscribe();
    this.subscriptions.delete(caller);
  }
}
