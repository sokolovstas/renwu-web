import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwDatePipe,
  RwIconComponent,
  RwButtonComponent,
} from '@renwu/components';
import { TaskSectionDataService } from '../task-sections/task-section-data.service';

@Component({
  selector: 'renwu-task-documents',
  standalone: true,
  imports: [
    AsyncPipe,
    RwDatePipe,
    RwIconComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './documents.component.html',
  styleUrl: './documents.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDocumentsComponent {
  readonly sections = inject(TaskSectionDataService);
  private creatingFor?: string;

  createDocument(id: string): void {
    this.creatingFor = id;
    globalThis.open(
      `/document?issue=${encodeURIComponent(id)}`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  @HostListener('window:focus')
  refreshAfterCreate(): void {
    if (this.creatingFor) {
      this.sections.reloadDocuments.next(this.creatingFor);
      this.creatingFor = undefined;
    }
  }
}
