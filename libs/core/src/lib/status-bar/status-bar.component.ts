import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwDurationToStringPipe,
  RwTooltipDirective,
} from '@renwu/components';
import { Issue, IssueChilds } from '../issue/issue.model';
import {
  GroupBarSegment,
  GroupBarValue,
  IssueGroupBarService,
} from './group-bar.service';
import { ParentProgressTooltipComponent } from './parent-progress-tooltip/parent-progress-tooltip.component';

@Component({
  selector: 'renwu-issue-status-bar',
  standalone: true,
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    RwButtonComponent,
    RwTooltipDirective,
    RwDurationToStringPipe,
    TranslocoPipe,
  ],
  templateUrl: './status-bar.component.html',
  styleUrl: './status-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssuesStatusBarComponent {
  private readonly groups = inject(IssueGroupBarService);
  private items: Issue[] = [];
  private fields = ['status'];
  protected compact = false;
  protected readonly tooltipParents = ParentProgressTooltipComponent;
  statusChilds: GroupBarSegment[] = [];
  progress = {
    issueTotal: 0,
    issueResolved: 0,
    estimatedTotal: 0,
    estimatedResolved: 0,
    estimateRemaining: 0,
    percents: 0,
  };

  @Output() itemClick = new EventEmitter<GroupBarValue>();

  @Input()
  set childs(value: IssueChilds) {
    this.compact = true;
    this.setItems(value?.childs, value);
  }

  @Input()
  set issues(items: Issue[]) {
    this.compact = false;
    this.setItems(items);
  }

  @Input()
  set groupBy(fields: string[]) {
    this.fields = fields ?? [];
    this.statusChilds = this.groups.buildSegments(this.items, this.fields);
  }

  private setItems(items: Issue[], totals?: IssueChilds): void {
    this.items = items || [];
    let estimated = 0;
    let resolved = 0;
    let completed = 0;
    let hasAllProgress = true;
    for (const issue of this.items) {
      const duration = issue.estimated_time || 0;
      estimated += duration;
      if (issue.status?.completed) {
        resolved++;
        completed += duration;
      } else if (issue.completion != null) {
        completed += Math.floor((duration * issue.completion) / 100);
      } else if (duration) {
        hasAllProgress = false;
      }
    }
    const issueTotal = Math.max(totals?.childs_total ?? 0, this.items.length);
    const issueResolved = totals?.childs_resolved ?? resolved;
    const estimatedTotal = totals?.childs_estimated_total ?? estimated;
    // The API derives done time from a rounded, whole-percent parent value.
    // Sum the children before rounding only when they cover the whole estimate.
    const estimatedResolved =
      hasAllProgress &&
      this.items.length === issueTotal &&
      estimated === estimatedTotal
        ? completed
        : (totals?.childs_completed_total ?? completed);
    const fraction =
      estimatedTotal > 0
        ? estimatedResolved / estimatedTotal
        : issueTotal > 0
          ? issueResolved / issueTotal
          : 0;
    this.progress = {
      issueTotal,
      issueResolved,
      estimatedTotal,
      estimatedResolved,
      estimateRemaining: Math.max(0, estimatedTotal - estimatedResolved),
      percents: Math.max(0, Math.min(1, fraction)) * 100,
    };
    this.statusChilds = this.groups.buildSegments(this.items, this.fields);
  }
}
