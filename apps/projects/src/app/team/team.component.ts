import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  ISelectItem,
  RwAlertService,
  RwSelectComponent,
} from '@renwu/components';
import {
  AvatarComponent,
  TeamPlanningComponent,
  RwUserService,
  SelectModelUser,
  User,
  UserType,
} from '@renwu/core';
import { firstValueFrom, map } from 'rxjs';
import { ParticipationComponent } from './participation.component';
import { ProjectService } from '../project.service';

@Component({
  selector: 'renwu-projects-team',
  standalone: true,
  imports: [
    ParticipationComponent,
    TeamPlanningComponent,
    AsyncPipe,
    RwPageComponent,
    AvatarComponent,
    RwSelectComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './team.component.html',
  styleUrl: './team.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamComponent {
  private projectService = inject(ProjectService);
  private userService = inject(RwUserService);

  readonly activeTab = signal<'members' | 'allocations'>('members');

  currentProject = this.projectService.currentProject;
  internalTeam = this.currentProject.pipe(
    map((c) => c.team.filter((t) => !this.userService.getIsExternal(t.user))),
  );
  externalTeam = this.currentProject.pipe(
    map((c) => c.team.filter((t) => this.userService.getIsExternal(t.user))),
  );
  managers = this.currentProject.pipe(map((c) => c.managers));
  admins = this.currentProject.pipe(map((c) => c.admins));
  internalModelUser = new SelectModelUser();
  externalModelUser = new SelectModelUser();
  adminModelUser = new SelectModelUser();
  managerModelUser = new SelectModelUser();
  constructor() {
    this.internalModelUser.filterFunction = (u: User) =>
      (u.type === UserType.INTERNAL || u.type === UserType.DUMMY) &&
      this.currentProject
        .getValue()
        .team.findIndex((t) => t.user.id === u.id) === -1;
    this.externalModelUser.filterFunction = (u: User) =>
      u.type === UserType.EXTERNAL &&
      this.currentProject
        .getValue()
        .team.findIndex((t) => t.user.id === u.id) === -1;

    this.adminModelUser.filterFunction = (u: User) =>
      this.currentProject.getValue().admins.findIndex((t) => t.id === u.id) ===
      -1;

    this.managerModelUser.filterFunction = (u: User) =>
      this.currentProject
        .getValue()
        .managers.findIndex((t) => t.id === u.id) === -1;
  }
  async addUserTo(
    user: ISelectItem<User>[],
    collection: 'external' | 'internal' | 'managers' | 'admins',
  ) {
    if (user?.[0]?.item) {
      await firstValueFrom(
        this.projectService.addUserTo(user[0].item, collection),
      );
    }
  }
  private readonly alerts = inject(RwAlertService);
  private readonly i18n = inject(TranslocoService);

  async confirmRemove(user: User) {
    const result = await firstValueFrom(
      this.alerts.confirm(
        this.i18n.translate('core.capacity-remove'),
        user.full_name || user.username,
        true,
      ),
    );
    if (result.affirmative) await this.removeUserFrom(user, 'internal');
  }

  async removeUserFrom(
    user: User,
    collection: 'external' | 'internal' | 'managers' | 'admins',
  ) {
    if (user) {
      await firstValueFrom(
        this.projectService.removeUserFrom(user, collection),
      );
    }
  }
}
