import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';

export interface MarkdownMessage {
  message: string;
  author?: { id?: string; name?: string };
}

/** Supplied by the messaging library, which already depends on core. */
export const RW_MARKDOWN_MESSAGES = new InjectionToken<{
  getMessage(id: string): Observable<MarkdownMessage>;
}>('rw-markdown-messages');
