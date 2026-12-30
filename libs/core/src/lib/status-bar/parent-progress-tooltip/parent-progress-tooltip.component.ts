import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwDurationToStringPipe } from '@renwu/components';
import type { GroupBarSegment } from '../group-bar.service';

@Component({
  host: { role: 'tooltip' },
  templateUrl: './parent-progress-tooltip.component.html',
  standalone: true,
  imports: [DecimalPipe, RwDurationToStringPipe, TranslocoPipe],
  styleUrl: './parent-progress-tooltip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParentProgressTooltipComponent {
  @Input() label = '';
  @Input() segment?: GroupBarSegment;
  @Input()
  data = {
    issueTotal: 0,
    issueResolved: 0,
    estimatedTotal: 0,
    estimatedResolved: 0,
    estimateRemaining: 0,
    percents: 0,
  };
}
