import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwDirectoryComponent,
  RwDirectoryItem,
  RwPageComponent,
} from '@renwu/app-ui';
import { RwButtonComponent } from '@renwu/components';
import { RwDataService } from '@renwu/core';
import { map } from 'rxjs';

@Component({
  selector: 'renwu-settings-workflows',
  standalone: true,
  imports: [
    AsyncPipe,
    RouterLink,
    RwPageComponent,
    RwButtonComponent,
    RwDirectoryComponent,
    TranslocoPipe,
  ],
  templateUrl: './workflows.component.html',
  styleUrl: './workflows.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkflowsComponent {
  readonly workflows = inject(RwDataService)
    .getWorkflows()
    .pipe(
      map((list) =>
        list.map(
          (flow): RwDirectoryItem => ({
            id: flow.id,
            title: flow.title || flow.id,
            detail: flow.description,
          }),
        ),
      ),
    );
}
