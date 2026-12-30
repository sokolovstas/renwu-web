import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwDatePipe,
  RwTooltipDirective,
} from '@renwu/components';
import {
  AvatarComponent,
  IssueHistoryItemComponent,
  RwFormatUserPipe,
} from '@renwu/core';
import { TaskSectionDataService } from '../task-sections/task-section-data.service';
import { groupHistoryByDay } from './history.utils';

const pageSize = 6;

@Component({
  selector: 'renwu-task-history',
  standalone: true,
  imports: [
    AvatarComponent,
    IssueHistoryItemComponent,
    RwFormatUserPipe,
    RwDatePipe,
    RwTooltipDirective,
    TranslocoPipe,
    RwButtonComponent,
  ],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryComponent {
  readonly sections = inject(TaskSectionDataService);
  readonly issueId = toSignal(this.sections.issueId$);
  readonly result = toSignal(this.sections.history$);
  private readonly limit = linkedSignal({
    source: this.issueId,
    computation: () => pageSize,
  });
  readonly days = computed(() =>
    groupHistoryByDay(this.result()?.data?.slice(0, this.limit()) ?? []),
  );
  readonly nextCount = computed(() =>
    Math.min(
      pageSize,
      Math.max(0, (this.result()?.data?.length ?? 0) - this.limit()),
    ),
  );

  showMore(): void {
    this.limit.update((limit) => limit + pageSize);
  }
}
