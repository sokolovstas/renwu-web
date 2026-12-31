import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  BacklogStat,
  RwDataService,
  injectIssueUpdates,
  refreshOn,
} from '@renwu/core';
import {
  combineLatest,
  map,
  switchMap,
  defer,
  distinctUntilChanged,
  filter,
} from 'rxjs';
import { ProjectService } from '../project.service';

const colors = [
  '#37b9a2',
  '#629df6',
  '#ac8df0',
  '#e9ab53',
  '#64c5df',
  '#e58398',
  '#9fc565',
  '#df9165',
];

function durationFormatter(locale: string) {
  const units = ['day', 'hour', 'minute', 'second'].map(
    (unit) =>
      new Intl.NumberFormat(locale, {
        style: 'unit',
        unit,
        unitDisplay: 'narrow',
      }),
  );
  return (seconds: number) => {
    const values = [
      Math.floor(seconds / 86400),
      Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ];
    return (
      values
        .map((n, i) => (n ? units[i].format(n) : ''))
        .filter(Boolean)
        .join(' ') || '—'
    );
  };
}

function distribution(stats: BacklogStat, locale: string) {
  const duration = durationFormatter(locale);
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const summary = stats.summary.filter((row) => !row.closed);
  const total = summary.reduce((sum, row) => sum + row.count, 0);
  let offset = 0;
  const rows = summary
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((row, index) => {
      const start = offset;
      const share = row.count / total;
      offset += share * 100;
      return {
        ...row,
        share,
        start,
        color: colors[index % colors.length],
        percentage:
          share < 0.001 ? '<' + percent.format(0.001) : percent.format(share),
        duration: duration(row.estimate),
      };
    });
  return {
    rows,
    total,
    remaining: duration(Number(stats.total_estimation)),
    empty: summary.filter((row) => !row.count),
  };
}

@Component({
  selector: 'renwu-projects-backlog',
  standalone: true,
  imports: [AsyncPipe, TranslocoPipe],
  templateUrl: './backlog.component.html',
  styleUrl: './backlog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BacklogComponent {
  private dataService = inject(RwDataService);
  private projectService = inject(ProjectService);

  private updates = injectIssueUpdates();
  readonly backlog = combineLatest([
    this.projectService.currentProject.pipe(
      map((c) => c?.id),
      filter(Boolean),
      distinctUntilChanged(),
      switchMap((id) =>
        defer(() => this.dataService.getBacklogStat(id)).pipe(
          refreshOn(this.updates([id])),
        ),
      ),
    ),
    inject(TranslocoService).langChanges$,
  ]).pipe(map(([stats, locale]) => distribution(stats, locale)));
}
