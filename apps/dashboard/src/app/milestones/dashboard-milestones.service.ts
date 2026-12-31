import { Injectable, inject } from '@angular/core';
import {
  Milestone,
  RwDataService,
  injectIssueUpdates,
  refreshOn,
} from '@renwu/core';
import { parseUtcLike } from '@renwu/utils';
import { differenceInCalendarDays } from 'date-fns';
import {
  catchError,
  defer,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';

export function milestoneRow(m: Milestone, now = new Date()) {
  const target = parseUtcLike(m.date);
  const forecast = parseUtcLike(m.date_calc);
  const total = m.childs_total || 0;
  const resolved = m.childs_resolved || 0;
  const late =
    !!target &&
    !m.archived &&
    (!total || resolved < total) &&
    differenceInCalendarDays(now, target) > 0;
  const slip =
    !!target &&
    !!forecast &&
    !m.archived &&
    (!total || resolved < total) &&
    differenceInCalendarDays(forecast, target) > 0;
  return {
    m,
    target,
    forecast,
    total,
    resolved,
    late,
    slip,
    percent: total ? Math.min(100, Math.round((resolved * 100) / total)) : 0,
  };
}

@Injectable()
export class DashboardMilestonesService {
  private updates = injectIssueUpdates();
  private data = inject(RwDataService);
  // The global directory provides IDs and project keys. Only the project
  // endpoint supplies completion counts, so load each selected project once.
  private loadDirectory() {
    return defer(() => this.data.getMilestones()).pipe(
      map((rows) => rows || []),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
  }
  directory = this.loadDirectory();
  invalidateDirectory() {
    this.directory = this.loadDirectory();
  }

  tracked(ids: string[]) {
    return this.directory.pipe(
      switchMap((directory) => {
        const selected = new Set(ids);
        const projects = new Map(
          directory
            .filter((m) => selected.has(m.id) && m.container?.id)
            .map((m) => [m.container.id, m.container]),
        );
        if (!projects.size) return of([] as Milestone[]);
        return defer(() =>
          forkJoin(
            [...projects].map(([projectId, container]) =>
              this.data.getMilestones(projectId).pipe(
                map((rows) =>
                  (rows || [])
                    .filter((m) => selected.has(m.id))
                    .map((m) => ({
                      ...m,
                      container: m.container?.key ? m.container : container,
                    })),
                ),
                catchError(() => of([] as Milestone[])),
              ),
            ),
          ),
        ).pipe(
          map((rows) => rows.flat()),
          refreshOn(this.updates([...projects.keys()])),
        );
      }),
      map((rows) => {
        const byId = new Map(rows.map((m) => [m.id, m]));
        return ids
          .filter((id) => byId.has(id))
          .map((id) => milestoneRow(byId.get(id)));
      }),
    );
  }
}
