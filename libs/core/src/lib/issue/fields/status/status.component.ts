import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { Color } from '@renwu/utils';
import { Resolution, Status } from '../../../settings/dictionary.model';

@Component({
  selector: 'renwu-issue-status',
  standalone: true,
  templateUrl: './status.component.html',
  styleUrl: './status.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IssueStatusComponent {
  @Input() fontSizePx: number | null = null;
  @Input()
  set value(value: Status | Resolution | null) {
    this.current = value;
    this.label = value?.label?.trim() || '';
    this.color = value?.color?.trim() || '';
    this.foreground = this.color
      ? new Color(this.color).getLuminance() > 0.179
        ? '#000'
        : '#fff'
      : '';
  }
  get value(): Status | Resolution | null {
    return this.current;
  }
  private current: Status | Resolution | null = null;
  protected color = '';
  protected label = '';
  protected foreground = '';
}
