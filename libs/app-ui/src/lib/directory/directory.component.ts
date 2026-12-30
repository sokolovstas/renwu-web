import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  IconName,
  RwButtonComponent,
  RwIconComponent,
  RwTextInputComponent,
} from '@renwu/components';
import { AvatarComponent, type User } from '@renwu/core';
import { RwTourAnchorDirective } from '../tour/tour-anchor/tour-anchor.directive';

export interface RwDirectoryItem {
  id: string;
  title: string;
  detail?: string;
  code?: string;
  user?: User;
  meta?: string;
  keywords?: string;
  badge?: {
    labelKey: string;
    icon?: IconName;
    tone?: 'neutral' | 'accent' | 'positive' | 'muted';
  };
  tourAnchor?: string;
}

export function directoryAccessBadge(
  shared: boolean,
): RwDirectoryItem['badge'] {
  return shared
    ? { labelKey: 'renwu.access-shared', icon: 'share', tone: 'accent' }
    : { labelKey: 'renwu.access-private', icon: 'lock-1' };
}

@Component({
  selector: 'renwu-directory',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    RwButtonComponent,
    RwIconComponent,
    RwTextInputComponent,
    RwTourAnchorDirective,
    AvatarComponent,
  ],
  templateUrl: './directory.component.html',
  styleUrl: './directory.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwDirectoryComponent {
  readonly items = input.required<readonly RwDirectoryItem[]>();
  readonly icon = input<IconName>('list');
  readonly prompt = input<string>();
  readonly emptyTitle = input.required<string>();
  readonly emptyHint = input<string>();
  readonly query = signal('');
  readonly order = signal<'asc' | 'desc' | undefined>(undefined);
  readonly normalized = computed(() => this.query().trim().toLowerCase());
  readonly results = computed(() => {
    const items = this.items();
    const order = this.order();
    const query = this.normalized();
    const terms = query.split(/\s+/);
    const matches = query
      ? items.filter((item) => {
          const haystack = [
            item.title,
            item.code,
            item.detail,
            item.meta,
            item.keywords,
          ]
            .join(' ')
            .toLowerCase();
          return terms.every((term) => haystack.includes(term));
        })
      : items;
    if (!order) return matches;
    const collator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    const direction = order === 'asc' ? 1 : -1;
    return [...matches].sort(
      (a, b) => direction * collator.compare(a.title, b.title),
    );
  });

  cycleOrder() {
    this.order.update((order) =>
      !order ? 'asc' : order === 'asc' ? 'desc' : undefined,
    );
  }
}
