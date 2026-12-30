import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  computed,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwDatePipe,
  RwDurationToStringPipe,
  RwTooltipDirective,
} from '@renwu/components';
import { RwSettingsService } from '../../settings/settings.service';
import { RwFormatUserPipe } from '../../user/format-user-pipe/format-user.pipe';
import { IssueStatusComponent } from '../fields/status/status.component';
import { IssueHrefComponent } from '../href/issue-href.component';
import { IssueChangeEvent, PulseIssueChangeEvent } from '../issue.model';
import { historyRows } from './history-changes';

@Component({
  selector: 'renwu-issue-history-item',
  standalone: true,
  imports: [
    NgTemplateOutlet,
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
  readonly rows = computed(() => historyRows(this.value(), this.idField()));
}
