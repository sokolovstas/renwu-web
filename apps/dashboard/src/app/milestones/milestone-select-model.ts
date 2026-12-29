import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { RW_SELECT_MODELS, SelectModelBase } from '@renwu/components';
import { Milestone } from '@renwu/core';
import { firstValueFrom } from 'rxjs';
import { DashboardMilestonesService } from './dashboard-milestones.service';

export class SelectModelTrackedMilestones extends SelectModelBase<string> {
  override many = true;
  override loadSelected = true;
  constructor(service: DashboardMilestonesService, i18n: TranslocoService) {
    super();
    this.dataHandler = async (_, value) => {
      const ids = Array.isArray(value) ? value : [];
      const options = await firstValueFrom(service.directory).catch(
        (): Milestone[] => [],
      );
      const labels = new Map(
        options.map((m) => [
          m.id,
          [
            m.container?.key,
            m.title || m.key,
            m.archived ? i18n.translate('dashboard.archived') : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ]),
      );
      if (ids.length)
        return ids.map((id) => ({
          id,
          label: labels.get(id) || i18n.translate('dashboard.unavailable'),
        }));
      const search = this.searchString.trim().toLocaleLowerCase();
      return options
        .filter((m) =>
          [labels.get(m.id), m.key]
            .join(' ')
            .toLocaleLowerCase()
            .includes(search),
        )
        .sort(
          (a, b) =>
            Number(!!a.archived) - Number(!!b.archived) ||
            labels.get(a.id).localeCompare(labels.get(b.id)),
        )
        .map((m) => ({ id: m.id, label: labels.get(m.id) }));
    };
  }
}

export function milestoneSelectModels() {
  const service = inject(DashboardMilestonesService);
  const i18n = inject(TranslocoService);
  return {
    ...inject(RW_SELECT_MODELS, { skipSelf: true }),
    TrackedMilestones: () => new SelectModelTrackedMilestones(service, i18n),
  };
}
