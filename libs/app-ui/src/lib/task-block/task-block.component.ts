import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  HostBinding,
  Input,
} from '@angular/core';
import {
  Issue,
  IssueAssigneesComponent,
  IssueCardComponent,
  IssuePriorityComponent,
  IssueStatusComponent,
  IssueTypeComponent,
} from '@renwu/core';
import { RwDurationToStringPipe, WORKDAY_SECONDS } from '@renwu/components';
import { Color } from '@renwu/utils';
@Component({
  selector: 'renwu-task-block',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RwDurationToStringPipe,
    IssueAssigneesComponent,
    IssueCardComponent,
    IssuePriorityComponent,
    IssueStatusComponent,
    IssueTypeComponent,
  ],
  templateUrl: './task-block.component.html',
  styleUrl: './task-block.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwTaskBlockComponent {
  @Input()
  issue: Issue;

  @Input()
  type: string;

  @Input()
  density = 'normal';

  @Input()
  colorMode = 'status';

  @Input() showLogs = false;
  @Input() @HostBinding('class.as-popover') asPopover = false;

  @Input() groupedFields: string[] = [];
  grouped(field: string): boolean {
    return this.groupedFields.includes(field);
  }
  get logged(): number {
    return (
      this.issue.time_logs?.reduce((sum, log) => sum + log.value, 0) ??
      this.issue.time_logged ??
      0
    );
  }

  @HostBinding('class')
  get hostClass(): string {
    return `rw-task-block rw-task-block--${this.type || 'empty'} rw-task-block--${this.density}`;
  }

  @HostBinding('style.--marker')
  get color(): string {
    if (this.colorMode === 'priority') {
      return this.issue?.priority?.color || 'var(--gray-400)';
    }
    if (this.colorMode === 'type') {
      return this.issue?.type?.color || 'var(--gray-400)';
    }
    return this.issue?.status?.color || 'var(--gray-400)';
  }

  readonly estimateLabelThreshold = 9 * WORKDAY_SECONDS;

  get estimateTextColor(): string {
    if (this.color.startsWith('var(')) return 'var(--black)';
    return new Color(this.color).getLuminance() > 0.179 ? '#111' : '#fff';
  }

  get completion(): number {
    const value = Number(this.issue?.completion ?? 0);
    return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  }
}

// Visual floor only. Labels and totals use the actual effort.
export function estimateBarDays(issue: Issue): number {
  return Math.max(0.5, (issue.estimated_time || 0) / WORKDAY_SECONDS);
}
