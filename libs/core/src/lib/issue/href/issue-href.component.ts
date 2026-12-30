import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwToastService, RwTooltipDirective } from '@renwu/components';
import { copyToClipboard } from '@renwu/utils';
import { Issue } from '../issue.model';

@Component({
  selector: 'renwu-issue-href',
  standalone: true,
  imports: [RwTooltipDirective, TranslocoPipe],
  templateUrl: './issue-href.component.html',
  styleUrl: './issue-href.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssueHrefComponent {
  private readonly router = inject(Router);
  private readonly toast = inject(RwToastService);
  private readonly i18n = inject(TranslocoService);
  @Input() title: string;
  @Input() key: string;
  @Input() issue: Pick<Issue, 'key' | 'id' | 'is_external' | 'title'>;
  @Input() linkButton = false;
  @Input() copyOnDoubleClick = false;
  @Input() openOnClick = true;

  get identifier(): string {
    return this.issue?.key?.trim() || this.key?.trim() || this.issue?.id || '';
  }
  getHref(): string | null {
    if (!this.identifier) return null;
    // The section outlet is a sibling of the current page. Keep the same URL
    // for a regular click, a new tab and a copied link, including active filters.
    return this.router.serializeUrl(
      this.router.createUrlTree(
        [{ outlets: { section: ['task', this.identifier] } }],
        {
          queryParamsHandling: 'preserve',
          preserveFragment: true,
        },
      ),
    );
  }
  open(event: MouseEvent): void {
    if (
      !this.openOnClick ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const href = this.getHref();
    if (!href) return;
    event.preventDefault();
    void this.router.navigateByUrl(href);
  }
  async copy(event: MouseEvent): Promise<void> {
    if (!this.copyOnDoubleClick || !this.identifier) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      await copyToClipboard((event.currentTarget as HTMLAnchorElement).href);
      this.toast.success(this.i18n.translate('core.link-copied'));
    } catch {
      this.toast.error(this.i18n.translate('core.link-copy-failed'));
    }
  }
}
