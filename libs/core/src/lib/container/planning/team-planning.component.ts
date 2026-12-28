import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  OnChanges,
} from '@angular/core';
import { WorkbotRulesComponent } from './workbot-rules.component';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom, timeout } from 'rxjs';
import { RwDataService } from '../../data/data.service';
import { RwPolicyService } from '../../policy/policy.service';
import { RwContainerService } from '../container.service';
import type { TeamBalance } from '../team-balance.model';
import {
  isoDay,
  monday,
  normalizeBalance,
  periodFor,
  setPeriod,
  sumFor,
  validBalance,
  weeksIn,
} from './balance';

@Component({
  selector: 'renwu-team-planning',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, WorkbotRulesComponent],
  templateUrl: './team-planning.component.html',
  styleUrl: './team-planning.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPlanningComponent implements OnChanges {
  private readonly api = inject(RwDataService);
  private readonly containers = inject(RwContainerService);
  private readonly policy = inject(RwPolicyService);
  readonly userId = input.required<string>();
  readonly projectId = input<string>();
  readonly expanded = signal(false);
  readonly state = signal<
    | 'idle'
    | 'loading'
    | 'ready'
    | 'saving'
    | 'error'
    | 'denied'
    | 'stale'
    | 'saved'
    | 'failed'
  >('idle');
  private version = 0;
  private allProjects = false;
  private original = '';
  rows: TeamBalance = [];
  weeks: string[] = [];
  date = isoDay(monday(Date.now()));
  readonly sum = sumFor;
  readonly valid = validBalance;
  readonly period = periodFor;
  readonly setPeriod = setPeriod;

  ngOnChanges() {
    this.version++;
    this.rows = [];
    this.expanded.set(false);
    this.state.set('idle');
  }

  toggle() {
    this.expanded.update((v) => !v);
    if (this.expanded() && this.state() === 'idle') void this.load();
  }

  async load() {
    const version = ++this.version;
    const id = this.userId();
    const project = this.projectId();
    this.state.set('loading');
    try {
      const canEditUser = await firstValueFrom(
        this.policy.canEditUser(id).pipe(timeout(10000)),
      );
      const allowed =
        canEditUser ||
        (project &&
          (await firstValueFrom(
            this.policy.canEditContainer(project).pipe(timeout(10000)),
          )));
      if (version !== this.version) return;
      if (!allowed) {
        this.state.set('denied');
        return;
      }
      const data = normalizeBalance(
        await firstValueFrom(this.api.getTeamBalance(id)),
      );
      if (version !== this.version) return;
      if (project && !data.some((r) => r.container.id === project))
        throw new Error('Membership changed');
      this.allProjects = canEditUser;
      this.rows = data;
      this.original = JSON.stringify(data);
      this.weeks = weeksIn(data);
      this.state.set('ready');
    } catch {
      if (version === this.version) this.state.set('error');
    }
  }

  addWeek() {
    const day = Date.parse(this.date);
    if (!Number.isFinite(day)) return;
    const week = new Date(monday(day)).toISOString();
    if (!this.weeks.includes(week)) this.weeks = [...this.weeks, week].sort();
    this.date = week.slice(0, 10);
  }

  removeWeek(week: string) {
    for (const row of this.rows)
      if (this.editable(row.container.id)) setPeriod(row, week, null);
    this.weeks = this.weeks.filter(
      (w) => w !== week || this.rows.some((r) => periodFor(r, w)),
    );
  }

  editable(id: string) {
    return this.allProjects || this.projectId() === id;
  }
  changed() {
    return JSON.stringify(this.rows) !== this.original;
  }

  async save() {
    if (
      !validBalance(this.rows) ||
      !this.changed() ||
      !['ready', 'failed', 'saved'].includes(this.state())
    )
      return;
    const version = this.version;
    const id = this.userId();
    const payload = normalizeBalance(this.rows);
    this.state.set('saving');
    try {
      // POST replaces the complete membership list, including archived projects.
      // Never submit a partial or obsolete list.
      const current = normalizeBalance(
        await firstValueFrom(this.api.getTeamBalance(id)),
      );
      if (version !== this.version) return;
      if (JSON.stringify(current) !== this.original) {
        this.state.set('stale');
        return;
      }
      const result = await firstValueFrom(
        this.api.saveTeamBalance(id, payload),
      );
      if (result?.result !== 'OK') throw new Error('Balance not saved');
      const cached = this.containers.containersIDMap.value;
      const updated = payload.flatMap((row) => {
        const c = cached.get(row.container.id);
        if (!c) return [];
        return [
          {
            ...c,
            team: (c.team ?? []).map((member) =>
              member.user?.id !== id
                ? member
                : {
                    ...member,
                    worker: row.is_worker,
                    reserve_shared: row.reserve_shared,
                    occupation_slots: [
                      {
                        title: 'Default',
                        slot_occupation: row.default_occupation,
                      },
                      ...row.periods.map((p) => ({
                        slot_start: p.period_start,
                        title: p.title,
                        slot_occupation: p.occupation,
                      })),
                    ],
                  },
            ),
          },
        ];
      });
      this.containers.updateContainers(updated);
      if (version !== this.version) return;
      this.rows = payload;
      this.original = JSON.stringify(payload);
      this.weeks = weeksIn(payload);
      this.state.set('saved');
    } catch {
      if (version === this.version) this.state.set('failed');
    }
  }
}
