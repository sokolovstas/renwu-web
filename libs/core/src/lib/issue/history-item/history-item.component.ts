import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwDatePipe,
  RwDurationToStringPipe,
  RwTooltipDirective,
} from '@renwu/components';
import type { Change } from 'diff';
import { RwSettingsService } from '../../settings/settings.service';
import { RwFormatUserPipe } from '../../user/format-user-pipe/format-user.pipe';
import { IssueStatusComponent } from '../fields/status/status.component';
import { IssueHrefComponent } from '../href/issue-href.component';
import { IssueChangeEvent, PulseIssueChangeEvent } from '../issue.model';
import { HistoryRow, historyPreview, historyRows } from './history-changes';

interface HistoryDisplayRow extends HistoryRow {
  preview?: Change[];
  lines: { label: string; parts: Change[] }[];
}

@Component({
  selector: 'renwu-issue-history-item',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RwButtonComponent,
    RwTooltipDirective,
    IssueHrefComponent,
    IssueStatusComponent,
    RwFormatUserPipe,
    RwDurationToStringPipe,
    RwDatePipe,
    TranslocoPipe,
  ],
  templateUrl: './history-item.component.html',
  styleUrl: './history-item.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssueHistoryItemComponent {
  readonly settingsService = inject(RwSettingsService);
  readonly value = input.required<IssueChangeEvent | PulseIssueChangeEvent>();
  readonly idField = input('id');
  @Input() showSource = true;
  @Input() showTime = true;
  @Input() showAuthor = true;
  readonly previewText = input(false);
  private readonly changes = computed(() =>
    historyRows(this.value(), this.idField()).map((row) => ({
      ...row,
      preview:
        this.previewText() && row.diff ? historyPreview(row.diff) : undefined,
    })),
  );
  readonly expanded = linkedSignal({
    source: this.value,
    computation: () => new Set<number>(),
  });
  readonly rows = computed<HistoryDisplayRow[]>(() =>
    this.changes().map((row, index) => {
      if (!row.diff) return { ...row, lines: [] };
      const parts =
        row.preview && !this.expanded().has(index) ? row.preview : row.diff;
      if (!this.previewText()) return { ...row, lines: [{ label: '', parts }] };
      const lines: HistoryDisplayRow['lines'] = [];
      if (parts.some((part) => part.removed))
        lines.push({
          label: 'core.history-before',
          parts: parts.filter((part) => !part.added),
        });
      if (parts.some((part) => part.added))
        lines.push({
          label: 'core.history-after',
          parts: parts.filter((part) => !part.removed),
        });
      return { ...row, lines };
    }),
  );

  toggleText(index: number): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }
}
