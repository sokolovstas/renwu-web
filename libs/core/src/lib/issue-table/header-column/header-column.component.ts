import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwTextInputComponent,
  RwTooltipDirective,
} from '@renwu/components';
import { ListOptions, SortFields } from '../../search/sort.model';

@Component({
  selector: 'renwu-issue-table-header-column',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwTextInputComponent,
    RwTooltipDirective,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './header-column.component.html',
  styleUrl: './header-column.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderColumnComponent {
  @Input() key: SortFields;
  @Input() label: string;
  @Input() sortable: boolean;
  @Input() groupable = false;
  @Output() groupChange = new EventEmitter<SortFields>();
  @Input() filterable: boolean;
  @Output() listOptionsChange = new EventEmitter<ListOptions>();
  @Input() listOptions: ListOptions = new ListOptions();

  protected get direction() {
    const sort = this.listOptions?.sort;
    return this.key === sort?.field ? sort?.direction : undefined;
  }
  sortColumn(): void {
    if (!this.sortable) return;
    const direction = this.direction;
    this.listOptionsChange.emit({
      ...this.listOptions,
      sort:
        direction === 'down'
          ? {}
          : {
              field: this.key,
              direction: direction === 'up' ? 'down' : 'up',
            },
    });
  }
  changeFilter(value: string): void {
    this.listOptionsChange.emit({
      ...this.listOptions,
      textFilter: { ...this.listOptions.textFilter, [this.key]: value },
    });
  }
}
