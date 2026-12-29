import {
  ChangeDetectionStrategy,
  Component,
  Input,
  ViewEncapsulation,
} from '@angular/core';

@Component({
  selector: 'renwu-task-layout',
  standalone: true,
  template: '<ng-content />',
  styleUrl: './task-layout.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-type]': 'type',
    '[attr.data-view]': 'view',
    '[attr.data-density]': 'density',
  },
})
export class RwTaskLayoutComponent {
  @Input() type: string;
  @Input() view: string;
  @Input() density: string;
}
