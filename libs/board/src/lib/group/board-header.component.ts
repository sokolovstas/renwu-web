import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AvatarComponent } from '@renwu/core';
import { RwDurationToStringPipe } from '@renwu/components';
import { BoardGroup, BoardGroupConfig } from '../board.model';
import { BoardHeaderContext, RW_BOARD_SETTINGS } from '../board.settings';

@Component({
  selector: 'renwu-board-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgComponentOutlet,
    AvatarComponent,
    TranslocoPipe,
    RwDurationToStringPipe,
  ],
  template: `
    @if (custom(); as component) {
      <ng-container *ngComponentOutlet="component; inputs: inputs()" />
    } @else {
      @if (config().headerRenderer !== 'plain') {
        @if (person(); as user) {
          <renwu-avatar
            [user]="$any(user)"
            size="26px"
            [showOnline]="false"
            [showTooltip]="false"
          />
        } @else if (color(); as dot) {
          <i [style.background-color]="dot"></i>
        }
      }
      <span class="name" [title]="group().label">{{
        group().id === '__unassigned'
          ? ('boards.quickFilters.unassigned' | transloco)
          : group().label
      }}</span>
      @if (config().headerRenderer === 'estimate' && estimate()) {
        <small>{{ estimate() | rwDurationToString: 'workdays' }}</small>
      }
    }
    <span
      class="count"
      [class.over]="group().wipLimit && group().items.length > group().wipLimit"
    >
      {{ group().items.length }}
      @if (group().wipLimit) {
        / {{ group().wipLimit }}
      }
    </span>
  `,
  styles: [
    `
      :host {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        font-weight: 600;
        text-align: left;
        line-height: 18px;
      }
      i {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex: none;
      }
      .name {
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      small,
      .count {
        font-size: 12px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .count {
        flex: none;
        background: color-mix(in srgb, currentColor 8%, transparent);
        border-radius: 7px;
        padding: 1px 6px;
      }
      .over {
        color: var(--error-color, #da4a45);
      }
    `,
  ],
})
export class BoardHeaderComponent {
  readonly group = input.required<BoardGroup>();
  readonly config = input.required<BoardGroupConfig>();
  private readonly settings = inject(RW_BOARD_SETTINGS);
  readonly custom = computed(() => {
    const key = this.config().headerRenderer;
    const components = this.settings.headers;
    return components && Object.prototype.hasOwnProperty.call(components, key)
      ? components[key].component
      : null;
  });
  readonly inputs = computed(() => ({
    context: {
      group: this.group(),
      config: this.config(),
      axis: this.config().view.id === 'rows' ? 'rows' : 'columns',
    } satisfies BoardHeaderContext,
  }));
  readonly person = computed(() => {
    const group = this.group();
    switch (this.config().field.id) {
      case 'assignee':
        return group.issue?.assignes_calc?.[0];
      case 'reporter':
        return group.sort?.reporter;
      default:
        return null;
    }
  });
  readonly color = computed(() => {
    const issue = this.group().issue;
    switch (this.config().field.id) {
      case 'status':
      case 'status-buckets':
        return issue?.status?.color;
      case 'priority':
        return issue?.priority?.color;
      case 'type':
        return issue?.type?.color;
      case 'resolution':
        return issue?.resolution?.color;
      default:
        return null;
    }
  });
  readonly estimate = computed(() =>
    this.group().items.reduce(
      (sum, task) => sum + (task.estimated_time || 0),
      0,
    ),
  );
}
