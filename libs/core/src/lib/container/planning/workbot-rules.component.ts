import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  OnChanges,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwSelectComponent } from '@renwu/components';
import { firstValueFrom, timeout } from 'rxjs';
import { RwDataService } from '../../data/data.service';
import { RwPolicyService } from '../../policy/policy.service';
import { RwContainerService } from '../container.service';
import type { Container } from '../container.model';
import type { Team } from '../team.model';

type Rules = NonNullable<Team['assignee_rules']>;

function memberRules(project: Container, id: string): Rules {
  const member = project.team?.find((m) => m.user?.id === id);
  if (!member) throw new Error('Membership changed');
  const r = member.assignee_rules;
  return {
    skills: [...(r?.skills ?? [])],
    labels: [...(r?.labels ?? [])],
    statuses: [...(r?.statuses ?? [])],
    types: [...(r?.types ?? [])],
    priorities: [...(r?.priorities ?? [])],
  };
}

@Component({
  selector: 'renwu-workbot-rules',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, RwSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workbot-rules.component.html',
  styleUrls: [
    './team-planning.component.scss',
    './workbot-rules.component.scss',
  ],
})
export class WorkbotRulesComponent implements OnChanges {
  private readonly api = inject(RwDataService);
  private readonly cache = inject(RwContainerService);
  private readonly policy = inject(RwPolicyService);
  readonly userId = input.required<string>();
  readonly projectId = input.required<string>();
  readonly projectKey = input.required<string>();
  readonly expanded = signal(false);
  readonly state = signal<
    | 'idle'
    | 'loading'
    | 'denied'
    | 'ready'
    | 'saving'
    | 'saved'
    | 'failed'
    | 'stale'
  >('idle');
  private version = 0;
  private original = '';
  draft: Rules;

  ngOnChanges() {
    this.version++;
    this.draft = undefined;
    this.expanded.set(false);
    this.state.set('idle');
  }

  toggle() {
    this.expanded.update((v) => !v);
    if (this.expanded() && this.state() === 'idle') void this.load();
  }
  async load() {
    const version = ++this.version;
    const project = this.projectId(),
      user = this.userId();
    this.state.set('loading');
    this.draft = undefined;
    try {
      const allowed = await firstValueFrom(
        this.policy.canEditContainer(project).pipe(timeout(10000)),
      );
      if (version !== this.version) return;
      if (!allowed) {
        this.state.set('denied');
        return;
      }
      const container = await firstValueFrom(this.api.getContainer(project));
      if (version !== this.version) return;
      const rules = memberRules(container, user);
      this.original = JSON.stringify(rules);
      this.draft = rules;
      this.state.set('ready');
    } catch {
      if (version === this.version) this.state.set('failed');
    }
  }
  changed() {
    return !!this.draft && this.original !== JSON.stringify(this.draft);
  }

  async save() {
    if (!this.changed() || !['ready', 'failed', 'saved'].includes(this.state()))
      return;
    const version = this.version;
    const project = this.projectId(),
      user = this.userId();
    const rules = this.draft;
    this.state.set('saving');
    try {
      // PUT replaces the entire container. Re-read first to preserve other edits.
      const latest = await firstValueFrom(this.api.getContainer(project));
      if (version !== this.version) return;
      if (this.original !== JSON.stringify(memberRules(latest, user))) {
        this.state.set('stale');
        return;
      }
      const team = latest.team.map((m) =>
        m.user?.id === user ? { ...m, assignee_rules: rules } : m,
      );
      const saved = await firstValueFrom(
        this.api.saveContainer(project, { ...latest, team }),
      );
      this.cache.updateContainers([saved]);
      if (version !== this.version) return;
      this.draft = memberRules(saved, user);
      this.original = JSON.stringify(this.draft);
      this.state.set('saved');
    } catch {
      if (version === this.version) this.state.set('failed');
    }
  }
}
