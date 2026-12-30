import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  inject,
  SecurityContext,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwModalBodyDirective,
  RwModalComponent,
  RwModalHeaderDirective,
  RwModalFooterDirective,
  RwTextInputComponent,
} from '@renwu/components';
import { JSONUtils, copyToClipboard } from '@renwu/utils';
import { Issue } from '../../issue/issue.model';

const defaults = {
  list: '<b><a href="%url%">%key%</a> · %status.label%</b><br>%title%',
  markdown: '- [%key%](%url%) · **%status.label%** · %title%',
  stripes: '- #%key% %title%',
  html: '<a href="%url%">%key%</a> | %type.label% | %status.label%<br>%title%<br><br>',
};
type Format = keyof typeof defaults;
const storageKey = 'renwu_export_format';

function templatesFromStorage(): typeof defaults {
  const saved = JSONUtils.parseLocalStorage<Partial<typeof defaults>>(
    storageKey,
    {},
  );
  const templates = { ...defaults };
  for (const key of Object.keys(templates) as Format[]) {
    if (typeof saved?.[key] === 'string') templates[key] = saved[key];
  }
  // Older HTML templates were escaped because the preview used innerHTML.
  templates.html = templates.html
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"');
  return templates;
}

function fieldText(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value))
    return value.map(fieldText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const label =
      record['label'] ??
      record['title'] ??
      record['full_name'] ??
      record['key'];
    return typeof label === 'string' ? label : '';
  }
  return String(value);
}

function escapeField(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

@Component({
  selector: 'renwu-issue-list-exporter-modal',
  standalone: true,
  imports: [
    RwModalComponent,
    RwModalBodyDirective,
    RwModalHeaderDirective,
    RwModalFooterDirective,
    RwButtonComponent,
    RwTextInputComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './list-exporter.component.html',
  styleUrl: './list-exporter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListExporterComponent {
  @ViewChild('rendered') private rendered?: ElementRef<HTMLElement>;
  private readonly sanitizer = inject(DomSanitizer);
  readonly issues = signal<Issue[]>([]);
  @Input() set list(value: Issue[]) {
    this.issues.set(value ?? []);
  }
  readonly formats: Format[] = ['list', 'markdown', 'stripes', 'html'];
  readonly format = signal<Format>('list');
  readonly templates = signal(templatesFromStorage());
  readonly template = computed(() => this.templates()[this.format()]);
  readonly custom = computed(() => this.template() !== defaults[this.format()]);
  readonly feedback = signal('');
  readonly edited = signal<string | null>(null);
  readonly limit = 200;
  readonly expanded = signal(false);
  readonly limited = computed(
    () => this.issues().length > this.limit && !this.expanded(),
  );
  readonly result = computed(() =>
    this.formatRows(
      this.limited() ? this.issues().slice(0, this.limit) : this.issues(),
    ),
  );

  private formatRows(rows: Issue[]): string {
    const template = this.template();
    const rich = this.format() === 'list';
    return rows
      .map((item) => this.renderTemplate(item, template))
      .join(rich ? '<br><br>' : '\n');
  }

  renderTemplate(issue: Issue, template: string): string {
    return template.replace(/%([\w.-]+)%/g, (_, key: string) => {
      if (key === 'url') {
        const id = issue.key || issue.id;
        return id
          ? globalThis.location.origin +
              '/task/list(section:task/' +
              encodeURIComponent(id) +
              ')'
          : '';
      }
      let data: unknown = issue;
      for (const part of key.split('.')) {
        if (
          data == null ||
          typeof data !== 'object' ||
          !Object.prototype.hasOwnProperty.call(data, part)
        )
          return '';
        data = (data as Record<string, unknown>)[part];
      }
      const text = fieldText(data);
      return this.format() === 'list' || this.format() === 'html'
        ? escapeField(text)
        : text;
    });
  }

  select(format: Format): void {
    if (this.format() === format) return;
    this.format.set(format);
    this.edited.set(null);
    this.feedback.set('');
  }
  saveCustom(value: string): void {
    this.edited.set(null);
    this.feedback.set('');
    this.templates.update((t) => ({ ...t, [this.format()]: value }));
    try {
      JSONUtils.setLocalStorage(storageKey, this.templates());
    } catch {
      this.feedback.set('core.export-storage');
    }
  }
  reset(): void {
    this.saveCustom(defaults[this.format()]);
  }

  async copy(): Promise<void> {
    try {
      const rich = this.rendered?.nativeElement;
      const full = this.limited()
        ? this.formatRows(this.issues())
        : (this.edited() ?? this.result());
      // A large export includes rows beyond the preview. Sanitize them before copying too.
      const html =
        rich && this.limited()
          ? (this.sanitizer.sanitize(SecurityContext.HTML, full) ?? '')
          : rich?.innerHTML;
      let text = rich?.innerText ?? full;
      if (rich && this.limited()) {
        const parsed = new DOMParser().parseFromString(
          html.replace(/<br\s*\/?>/gi, '\n'),
          'text/html',
        );
        text = parsed.body.textContent ?? '';
      }
      if (
        rich &&
        typeof ClipboardItem !== 'undefined' &&
        navigator.clipboard?.write
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([text], { type: 'text/plain' }),
            'text/html': new Blob([html], { type: 'text/html' }),
          }),
        ]);
      } else {
        await copyToClipboard(text);
      }
      this.feedback.set('core.export-copied');
    } catch {
      this.feedback.set('core.export-copy-error');
    }
  }
}
