import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwPageComponent,
  RwDirectoryComponent,
  RwDirectoryItem,
  RwPageWithSidebarComponent,
  RwTourAnchorDirective,
} from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwModalService,
} from '@renwu/components';

import { BehaviorSubject, combineLatest, map, exhaustMap, tap } from 'rxjs';
import { AddProjectComponent } from '../add-project/add-project.component';
import { ProjectService } from '../project.service';

@Component({
  selector: 'renwu-projects-list',
  standalone: true,
  imports: [
    AsyncPipe,
    RwDirectoryComponent,
    RwPageComponent,
    RwPageWithSidebarComponent,
    FormsModule,
    RwCheckboxComponent,
    RwButtonComponent,
    RwTourAnchorDirective,
    TranslocoPipe,
  ],
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListComponent {
  private projectService = inject(ProjectService);
  private modalService = inject(RwModalService);

  showArchived = new BehaviorSubject<boolean>(false);
  containers = combineLatest([
    this.showArchived,
    this.projectService.projects,
  ]).pipe(
    map(([showArchived, projects]) =>
      projects
        .filter((project) => showArchived || !project.archived)
        .map(
          (project): RwDirectoryItem => ({
            id: project.key,
            title: project.title || project.key,
            code: project.key,
            detail: project.lead?.full_name || project.lead?.username,
            keywords: project.lead?.username,
            badge: project.archived
              ? {
                  labelKey: 'projects.archived',
                  icon: 'archive',
                  tone: 'muted',
                }
              : undefined,
            tourAnchor: 'projects-container-' + project.key,
          }),
        ),
    ),
  );
  addProject() {
    const addModal = this.modalService.add(AddProjectComponent);
    addModal.added
      .pipe(
        exhaustMap((data) => this.projectService.addProject(data)),
        tap(() => this.modalService.close()),
      )
      .subscribe();
  }
}
