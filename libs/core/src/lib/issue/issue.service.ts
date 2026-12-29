import { Location } from '@angular/common';
import { DestroyRef, Injectable, OnDestroy, inject } from '@angular/core';
import { RwAlertService, RwToastService } from '@renwu/components';
import { getUnixTime, parseISO } from 'date-fns';
import {
  BehaviorSubject,
  EMPTY,
  Observable,
  Subject,
  firstValueFrom,
  forkJoin,
  from,
  merge,
  of,
  throwError,
} from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  map,
  shareReplay,
  switchMap,
  tap,
  withLatestFrom,
} from 'rxjs/operators';
// import { TimelogComponent } from 'projects/core/src/lib/issue/timelog/timelog.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { JSONUtils } from '@renwu/utils';
import { ContainerD } from '../container/container.model';
import { RwContainerService } from '../container/container.service';
import { MilestoneD } from '../container/milestone.model';
import { RwDataService } from '../data/data.service';
import {
  Priority,
  Status,
  Type,
  WorkflowTransition,
} from '../settings/dictionary.model';
import { RwSettingsService } from '../settings/settings.service';
import { UserD } from '../user/user.model';
import { RwUserService } from '../user/user.service';
import { RwWebsocketService } from '../websocket/websocket.service';
import { Attachment, Issue, IssueLink, IssueLinks, TimeLog } from './issue.model';

@Injectable({ providedIn: 'root' })
export class RwIssueService implements OnDestroy {
  private readonly transloco = inject(TranslocoService);
  private readonly dataService = inject(RwDataService);
  private readonly toastService = inject(RwToastService);
  private readonly userService = inject(RwUserService);
  private readonly alertService = inject(RwAlertService);
  private readonly containerService = inject(RwContainerService);
  private readonly settingsService = inject(RwSettingsService);
  private readonly destroy = inject(DestroyRef);
  private readonly websocketService = inject(RwWebsocketService);
  private readonly router = inject(Router);

  private readonly location = inject(Location);
  private boardDraft: Issue | undefined;

  public key = new Subject<string>();

  /**
   * Issues that will become children when the current `new` task is created
   * (e.g. timeline “+ parent”). Shown in Subtasks on the create form.
   */
  private readonly pendingSubtasksSubject = new BehaviorSubject<IssueLink[]>([]);
  readonly pendingSubtasks = this.pendingSubtasksSubject.asObservable();

  issueStorage: Issue;

  issueForm = new FormGroup({
    id: new FormControl(''),
    todos: new FormArray<
      FormGroup<{
        is_done: FormControl<boolean>;
        description: FormControl<string>;
      }>
    >([]),
    fav_users: new FormControl<string[]>([]),
    key: new FormControl(''),
    title: new FormControl('', {
      validators: [Validators.required, Validators.minLength(2)],
    }),
    container: new FormControl<ContainerD>(null, {
      validators: [Validators.required],
    }),
    milestones: new FormControl<MilestoneD[]>(null),
    type: new FormControl<Type>(null),
    priority: new FormControl<Priority>(null),
    status: new FormControl<Status>(null),
    labels: new FormControl<string[]>([]),
    // skill: new FormControl<string>(null),
    affected_versions: new FormControl<MilestoneD[]>(null),
    assignes: new FormControl<UserD[]>([]),
    watchers: new FormControl<UserD[]>([]),
    description: new FormControl(''),
    estimated_time: new FormControl(4 * 60 * 60, {
      validators: [Validators.required, Validators.min(1)],
    }),
    links: new FormControl<IssueLinks>(
      {
        parent: [],
        related: [],
        prev_issue: [],
        next_issue: [],
      },
      { nonNullable: true },
    ),
    attachments: new FormControl<Attachment[]>([], { nonNullable: true }),
    time_logs: new FormControl<TimeLog[]>([], { nonNullable: true }),
    time_logged: new FormControl<number>(0, { nonNullable: true }),
    completion: new FormControl<number>(0, { nonNullable: true }),
    have_childs: new FormControl<boolean>(false, { nonNullable: true }),
  });

  private template = new Subject<Issue>();

  private issueInt = this.key.pipe(
    tap((key) => {
      this.boardDraft = key === 'new' ? this.readBoardDraft() : undefined;
      // Leaving the create form discards staged subtasks (create() clears after save).
      if (key && key !== 'new') {
        this.clearPendingSubtasks();
      }
    }),
    switchMap((key) =>
      merge(
        from(this.initIssue({ key }, this.boardDraft)),
        this.template.pipe(
          switchMap((t) => from(this.initIssue({ ...t, key }))),
        ),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  refresher = this.issueInt.pipe(
    switchMap((task) => this.websocketService.onIssueEvent([task.id])),
    filter((e) => e.type !== 'issue_delete'),
  );

  issue = merge(
    this.issueInt,
    this.refresher.pipe(
      withLatestFrom(this.issueInt),
      switchMap(([, task]) => {
        if (!task?.key || task.key === 'new' || task.id === 'new') {
          return EMPTY;
        }
        return from(this.initIssue({ key: task.key }));
      }),
    ),
  ).pipe(
    debounceTime(100),
    tap((t) => {
      // The board draft already includes project defaults. Emitting its
      // initial reset would start a second template load and erase the draft.
      this.patchIssue(t, { reset: true, emitEvent: !this.boardDraft });
      this.setPrevState();
    }),
    tap((t) => {
      this.websocketService.clearId('issuedetail');
      this.websocketService.pushId('issuedetail', t.id);
      this.websocketService.sendView();
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  favorite = merge(
    this.issue,
    this.issueForm.valueChanges.pipe(map(() => this.issueForm.getRawValue())),
  ).pipe(map((t) => t.fav_users?.includes(this.userService.getId())));

  /** Current user is listed in `watchers` (also updated after watch/unwatch API). */
  watchingSelf = merge(
    this.issue,
    this.issueForm.valueChanges.pipe(map(() => this.issueForm.getRawValue())),
  ).pipe(
    map(() => this.isCurrentUserWatching()),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  newIssue = this.issue.pipe(map((p) => p.id === 'new'));

  prevValue = new BehaviorSubject<Issue>(this.issueForm.getRawValue());

  transitions = this.prevValue.pipe(
    filter((t) => !!t?.id),
    switchMap((t) =>
      t.id === 'new'
        ? of([] as WorkflowTransition[])
        : this.dataService.getIssueTransitions(t.id),
    ),
  );

  constructor() {
    this.issueForm.valueChanges
      .pipe(
        map(() => this.issueForm.getRawValue()),
        filter((v) => !!v?.key),
        map((v) => JSONUtils.jsonClone(v)),
        filter((newValue) => this.prevValue.getValue().id === newValue.id),
        switchMap((newValue) => {
          return this.save(this.prevValue.getValue(), newValue);
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe();

    this.issueForm.valueChanges
      .pipe(
        map((v) => JSONUtils.jsonClone(v)),
        filter((newValue) => newValue.id === 'new'),
        tap(async (newValue) => {
          if (
            newValue?.container?.id &&
            this.prevValue.getValue()?.container?.id !== newValue?.container?.id
          ) {
            this.rememberLastUsedContainer(newValue.container);
            const template = await this.containerService.getIssueTemplate(
              newValue?.container?.id,
            );
            if (this.issueForm.value.id !== 'new' ||
                this.issueForm.value.container?.id !== newValue.container.id) return;
            const patch = { ...template };
            // Keep the chosen axis values (including subsequent user edits)
            // when the project is selected after opening the form.
            for (const field of ['assignes', 'type', 'priority', 'status'] as const) {
              if (this.boardDraft?.[field] != null) delete patch[field];
            }
            this.patchIssue(patch);
            this.setPrevState();
          }
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe();
  }

  ngOnDestroy() {
    this.websocketService.clearId('issuedetail');
  }

  updateFromTemplate(issue: Issue) {
    this.template.next(issue);
  }

  setPendingSubtasks(children: IssueLink[]): void {
    this.pendingSubtasksSubject.next(
      (children ?? []).filter((c) => !!c?.id).map((c) => ({ ...c })),
    );
  }

  clearPendingSubtasks(): void {
    if (this.pendingSubtasksSubject.value.length) {
      this.pendingSubtasksSubject.next([]);
    }
  }

  removePendingSubtask(id: string): void {
    const next = this.pendingSubtasksSubject.value.filter(
      (c) => String(c.id) !== String(id),
    );
    this.pendingSubtasksSubject.next(next);
  }

  private readBoardDraft(): Issue | undefined {
    const state = this.router.currentNavigation()?.extras.state ?? this.location.getState();
    const draft = (state as { draftIssue?: Issue })?.draftIssue;
    if (draft?.id !== 'new') return undefined;
    const fields: Issue = {};
    for (const field of ['container', 'type', 'priority', 'status', 'assignes', 'labels', 'milestones'] as const) {
      if (draft[field] != null) Object.assign(fields, { [field]: draft[field] });
    }
    return fields;
  }

  async initIssue(issue: Issue, draft?: Issue) {
    if (issue.key === 'new' || !issue.key) {
      issue.id = 'new';
      issue.key = 'new';
    }
    if (issue.id === 'new') {
      if (draft?.container?.id) issue.container = draft.container;
      if (!issue.container?.id) {
        const fromRoute = await this.containerFromProjectRoute();
        if (fromRoute) {
          issue.container = fromRoute;
        } else {
          const last = this.settingsService.user.last_used_container;
          if (last?.id) {
            issue.container = {
              id: last.id,
              key: last.key,
              title: last.title,
            };
          }
        }
      }

      let issueTemplate: Partial<Issue> = {};
      if (issue.container?.id) {
        issueTemplate = await this.containerService.getIssueTemplate(
          issue.container.id,
        );
      } else {
        issueTemplate =
          await this.containerService.getGlobalIssueDefaults();
      }

      issue = { ...issue, ...issueTemplate, ...draft };
      // Search results can contain only a project ID and key.
      if (draft?.container?.id && issueTemplate.container?.id === draft.container.id) {
        issue.container = issueTemplate.container;
      }

      if (!issue.type?.id || !issue.priority?.id || !issue.status?.id) {
        const defaults =
          await this.containerService.getGlobalIssueDefaults(issue);
        issue.type = issue.type?.id ? issue.type : defaults.type;
        issue.priority = issue.priority?.id
          ? issue.priority
          : defaults.priority;
        issue.status = issue.status?.id ? issue.status : defaults.status;
      }

      if (!issue.assignes) {
        issue.assignes = [];
      }
      if (!issue.estimated_time || issue.estimated_time === 0) {
        issue.estimated_time = 4 * 60 * 60;
      }
      if (!issue.links) {
        issue.links = {
          parent: [],
          next_issue: [],
          prev_issue: [],
          related: [],
        };
      } else {
        issue.links = this.normalizeIssueLinks(issue.links);
      }
      issue.title = issue.title || '';
      issue.attachments = [];
      issue.time_logs = [];
      issue.time_logged = issue.time_logged ?? 0;
      issue.have_childs = issue.have_childs ?? false;
      issue.assignes_calc = [];
      issue.watchers = [];
      issue.completion = 0;
      return JSONUtils.jsonClone(issue);
    } else {
      issue = { id: issue.id, key: issue.key };
      return firstValueFrom(this.loadIssue(issue));
    }
  }

  /** When opening task/new from /project/:key/..., prefill that container. */
  private async containerFromProjectRoute(): Promise<ContainerD | null> {
    const match = this.router.url.match(/\/project\/([^/?#(]+)/);
    const key = match?.[1] ? decodeURIComponent(match[1]) : '';
    if (!key || key === 'new') {
      return null;
    }
    const container = await firstValueFrom(
      this.containerService.getContainerByKey(key),
    ).catch((): null => null);
    if (!container?.id) {
      return null;
    }
    return {
      id: container.id,
      title: container.title,
      key: container.key,
    };
  }

  private rememberLastUsedContainer(container: ContainerD | null | undefined): void {
    if (!container?.id) {
      return;
    }
    const prev = this.settingsService.user.last_used_container;
    if (
      prev?.id === container.id &&
      prev?.key === container.key &&
      prev?.title === container.title
    ) {
      return;
    }
    this.settingsService.user.last_used_container = {
      id: container.id,
      key: container.key,
      title: container.title,
    };
  }

  createAnother(issue: Issue) {
    const another = JSONUtils.jsonClone(issue);
    another.id = 'new';
    another.title = '';
    another.key = null;
    another.keys = null;
    another.description = '';
    another.watchers = null;
    another.attachments = [];
    another.time_logs = [];
    another.have_childs = false;
    another.fav_users = [];
    another.todos = [];
    if (another.links) {
      if (another.links.related) {
        another.links.related = [];
      }
      if (another.links.prev_issue) {
        another.links.prev_issue = [];
      }
      if (another.links.next_issue) {
        another.links.next_issue = [];
      }
    }
    return another;
  }
  loadIssue(issue: Issue) {
    return this.dataService.getIssue(issue.key || issue.id);
  }
  create() {
    const issue = this.issueForm.getRawValue();
    if (issue.id !== 'new') {
      return throwError(() => null);
    }
    issue.id = null;
    issue.key = null;
    const pendingChildren = [...this.pendingSubtasksSubject.value];
    return this.dataService.addIssue(issue).pipe(
      switchMap((created) =>
        this.attachPendingSubtasks(created, pendingChildren).pipe(
          map(() => created),
          catchError(() => of(created)),
        ),
      ),
      tap(() => {
        this.rememberLastUsedContainer(issue.container);
        this.clearPendingSubtasks();
        this.patchIssue(this.createAnother(issue));
      }),
    );
  }

  /** After parent create: set each pending issue's `links.parent` to the new task. */
  private attachPendingSubtasks(
    parent: Issue,
    children: IssueLink[],
  ): Observable<unknown> {
    if (!parent?.id || !children.length) {
      return of(null);
    }
    const parentLink: IssueLink = {
      id: String(parent.id),
      title: parent.title ?? '',
      key: parent.key ?? '',
      have_childs: true,
    } as IssueLink;
    return forkJoin(
      children.map((childRef) =>
        this.dataService.getIssue(String(childRef.id)).pipe(
          switchMap((child) => {
            if (!child?.id) {
              return of(null);
            }
            const existing = child.links?.parent ?? [];
            if (
              existing.some((p) => String(p.id) === String(parentLink.id))
            ) {
              return of(null);
            }
            const links: IssueLinks = {
              parent: [...existing, parentLink],
              related: child.links?.related ?? [],
              prev_issue: child.links?.prev_issue ?? [],
              next_issue: child.links?.next_issue ?? [],
            };
            return this.dataService.saveIssue(String(child.id), {
              links,
            } as Issue);
          }),
          catchError(() => of(null)),
        ),
      ),
    );
  }
  save(issuePrev: Issue, issue: Issue) {
    if (issue?.id === 'new' || !issue?.id) {
      return of(null);
    }
    const diff = this.getDiff(issuePrev, issue);
    if (diff.links) {
      // Payload omits empty date fields; cast keeps Partial<Issue> typing for HTTP layer.
      diff.links = this.normalizeIssueLinksForSave(diff.links) as IssueLinks;
    }

    // Skip status on save
    if (issuePrev.status.id !== issue.status.id) {
      delete diff.status;
      return this.transitIssue(issuePrev.status, issue.status);
    }

    if (this.diffNotEmpty(diff)) {
      return this.dataService.saveIssue(String(issue.id), diff).pipe(
        // transit issue
        catchError(() => {
          this.toastService.error(
            this.transloco.translate('core.failed-to-save-issue'),
          );
          return of(issuePrev);
        }),
        map(() => {
          this.toastService.success(
            this.transloco.translate('core.issue-saved-successfully'),
          );
          this.setPrevState();
          return issue;
        }),
      );
    }
    return of(issue);
  }
  delete() {
    const issue = this.issueForm.getRawValue();
    return this.alertService
      .confirm(
        this.transloco.translate('core.delete-%issue.key%?'),
        this.transloco.translate(
          'core.are-you-sure-you-want-to-delete-task-"%issue.key%"?',
        ),
        true,
        this.transloco.translate('core.delete'),
        this.transloco.translate('core.cancel'),
      )
      .pipe(
        switchMap((data) => {
          if (data && data.affirmative) {
            return this.dataService.deleteIssue(issue.id).pipe(map(() => true));
          }
          return of(false);
        }),
      );
  }
  getDiff(issuePrev: Issue, issue: Issue): Partial<Issue> {
    const result: Partial<Issue> = {};
    if (!issuePrev) {
      return result;
    }

    for (const k of Object.keys(issue)) {
      const issueKey = k as keyof Issue;
      if (k === 'title' && (!issue[k] || issue[k].trim().length === 0)) {
        continue;
      }
      if (k === 'date_last_update') {
        continue;
      }
      if (k === 'version') {
        continue;
      }

      let notEqual = !JSONUtils.jsonCompare(
        issuePrev[issueKey],
        issue[issueKey],
      );
      if (
        notEqual &&
        ((issuePrev[issueKey] === null && issue[issueKey] === undefined) ||
          (issuePrev[issueKey] === undefined && issue[issueKey] === null))
      ) {
        notEqual = false;
      }
      if (notEqual) {
        (
          result as Record<keyof Issue, Issue[keyof Issue]>
        )[issueKey] = issue[issueKey] as Issue[keyof Issue];
      }
    }
    return result;
  }
  diffNotEmpty(diff: Partial<Issue>) {
    return Object.keys(diff).length > 0;
  }
  setFavorite(value: boolean) {
    const favUsers = this.issueForm.getRawValue().fav_users;
    if (value) {
      favUsers.push(this.userService.getId());
      return this.dataService
        .addFavoriteIssue(this.issueForm.getRawValue().id)
        .pipe(
          tap(() =>
            this.issueForm.patchValue({
              fav_users: favUsers,
            }),
          ),
        );
    } else {
      favUsers.splice(favUsers.indexOf(this.userService.getId()), 1);
      return this.dataService
        .deleteFavoriteIssue(this.issueForm.getRawValue().id)
        .pipe(tap(() => this.issueForm.patchValue({ fav_users: favUsers })));
    }
  }

  private isCurrentUserWatching(): boolean {
    const uid = String(this.userService.getId());
    const list = this.issueForm.getRawValue().watchers ?? [];
    return list.some((w) => String(w?.id ?? '') === uid);
  }

  /** Subscribe to add/remove current user as watcher via `/issue/:id/watch`. */
  setWatchingSelf(watch: boolean): Observable<Issue | null> {
    const raw = this.issueForm.getRawValue();
    if (raw.id === 'new' || !raw.id) {
      this.toastService.info(
        this.transloco.translate('task.watch-save-first'),
      );
      return of(null);
    }
    const id = String(raw.id);
    const key = raw.key || id;
    const reloadWatchers = (call: Observable<unknown>) =>
      call.pipe(
        switchMap(() => this.dataService.getIssue(key)),
        tap((issue) => {
          this.patchIssue(
            { watchers: issue.watchers ?? [] },
            { emitEvent: true },
          );
          this.setPrevState();
        }),
        catchError(() => {
          this.toastService.error(
            this.transloco.translate('core.failed-to-save-issue'),
          );
          return of(null);
        }),
      );
    if (watch) {
      return reloadWatchers(this.dataService.addInIssueWatchers(id));
    }
    return reloadWatchers(this.dataService.removeFromIssueWatchers(id));
  }

  toggleWatchingSelf(): Observable<Issue | null> {
    return this.setWatchingSelf(!this.isCurrentUserWatching());
  }

  // toggleTimeLogger(issue: Issue, newStatus?: Status): Observable<boolean> {
  //   return of(true);
  //   const timelog: TimelogComponent = this.modalService.add(
  //     TimelogComponent,
  //     { issue: issue, newStatus: newStatus },
  //   );
  //   timelog.completed.subscribe((changed) => {
  //     if (changed) {
  //       this.onSave();
  //       if (newStatus) {
  //         this.onPostTimeHandler(issue, newStatus);
  //       } else {
  //         this.loadIssue(issue);
  //       }
  //       this.modalService.close();
  //       observer.next(true);
  //     }
  //   });
  // }
  // onPostTimeHandler(issue: Issue, newStatus: Status) {
  //   this.dataService
  //     .changeStatusIssue(issue.id, newStatus)
  //     .subscribe((data) => {
  //       this.loadIssue(issue);
  //       // this.onSave();
  //     });
  // }
  changeIssueStatus(from: Status, to: Status) {
    this.patchIssue({ status: to }, { emitEvent: true });
  }
  transitIssue(from: Status, to: Status) {
    const issueInput = this.issueForm.getRawValue();
    return this.dataService.getIssue(issueInput.key || issueInput.id).pipe(
      switchMap((issue) => {
        if (to.completed && !issue.status.completed && issue.todos) {
          for (let i = 0; i < issue.todos.length; ++i) {
            if (!issue.todos[i].is_done) {
              return this.alertService
                .alert(
                  this.transloco.translate(
                    'core.you-can-not-completed-this-issue',
                  ),
                  this.transloco.translate('core.make-all-todo'),
                )
                .pipe(map((): null => null));
            }
          }
        }
        if (to.log_time && !issue.have_childs) {
          return of(issue);
          // this.toggleTimeLogger(issue, to).subscribe(() => {
          //   issueInput.status = to;
          //   if (this.originalIssue) {
          //     this.originalIssue.status = to;
          //   }
          //   observer.next(true);
          // });
        }
        return of(issue);
        // else if (
        //   !issue.have_childs &&
        //   ((issue.status.completed && !to.completed) ||
        //     (issue.status.in_progress && !to.in_progress))
        // ) {
        // const timelog: TimelogComponent = this.modalService.add(
        //   TimelogComponent,
        //   { issue: issue, to: to }
        // );
        // timelog.completed.subscribe((changed) => {
        //   if (changed) {
        //     issueInput.status = to;
        //     if (this.originalIssue) {
        //       this.originalIssue.status = to;
        //     }
        //     this.onSave();
        //     this.onPostTimeHandler(issue, to);
        //     this.modalService.close();
        //   }
        //   observer.next(true);
        // });
        // } else {
        // issueInput.status = to;
        // if (this.originalIssue) {
        //   this.originalIssue.status = to;
        // }
        // this.onPostTimeHandler(issue, to);
        // observer.next(true);
        // }
      }),
      switchMap((issue) => {
        if (issue) {
          return this.dataService.changeStatusIssue(String(issue.id), to).pipe(
            catchError(() => {
              this.toastService.error(
                this.transloco.translate('core.failed-to-save-issue'),
              );
              this.patchIssue({ status: from });
              return of(issueInput);
            }),
            tap(() => {
              this.toastService.success(
                this.transloco.translate('core.issue-saved-successfully'),
              );
              this.patchIssue({ status: to });
              this.setPrevState();
            }),
          );
        }
        this.patchIssue({ status: from });
        this.setPrevState();
        return of(null);
      }),
    );
  }
  getFlags(issue: Issue, isGroup?: boolean): IssueFlags {
    const flags: IssueFlags = {
      manual: false,
      notPlanning: false,
      notPosted: false,
      canDrag: false,
      canDragManual: false,
      offset: false,
      noAssignee: false,
    };
    const flagNotPosted =
      !issue.date_start && !issue.date_start_calc && !isGroup;

    flags.manual = !issue.auto_scheduling; // ||
    // !this.containerService.currentContainer.auto_scheduling;

    flags.notPlanning =
      !flags.manual && flagNotPosted && issue.status && !issue.status.rebot;
    flags.notPosted = flags.manual && flagNotPosted;
    flags.canDrag =
      !flags.notPosted &&
      !issue.have_childs &&
      (!!issue.date_start || !!issue.date_start_calc);
    flags.canDragManual = flags.canDrag && flags.manual;
    flags.offset =
      !issue.auto_scheduling &&
      issue.date_start_calc &&
      issue.date_start &&
      getUnixTime(parseISO(issue.date_start_calc)) <
        getUnixTime(parseISO(issue.date_start));
    flags.noAssignee =
      !flags.manual &&
      (!issue.assignes_calc || !issue.assignes_calc.length) &&
      (!issue.assignes || !issue.assignes.length) &&
      !issue.have_childs &&
      !isGroup;
    return flags;
  }
  setPrevState() {
    this.prevValue.next(this.issueForm.getRawValue());
  }
  private normalizeIssueLinks(links: IssueLinks | null | undefined): IssueLinks {
    return {
      parent: links?.parent ?? [],
      related: links?.related ?? [],
      prev_issue: links?.prev_issue ?? [],
      next_issue: links?.next_issue ?? [],
    };
  }

  /** Backend expects lightweight link objects; drop UI-only nested fields (e.g. status object). */
  private normalizeIssueLinksForSave(
    links: IssueLinks | null | undefined,
  ): IssueLinks {
    const normalizeBucket = (arr: IssueLink[] | undefined): IssueLink[] =>
      (arr ?? []).map((l) => {
        const ds = (l?.date_start ?? '').trim();
        const de = (l?.date_end ?? '').trim();
        const out = {
          id: String(l?.id ?? ''),
          title: l?.title ?? '',
          key: l?.key ?? '',
          have_childs: !!l?.have_childs,
        } as IssueLink;
        if (ds) {
          out.date_start = ds;
        }
        if (de) {
          out.date_end = de;
        }
        return out;
      });
    return {
      parent: normalizeBucket(links?.parent),
      related: normalizeBucket(links?.related),
      prev_issue: normalizeBucket(links?.prev_issue),
      next_issue: normalizeBucket(links?.next_issue),
    };
  }

  patchIssue(
    issue: Issue,
    params: { emitEvent?: boolean; reset?: boolean } = {
      emitEvent: false,
      reset: false,
    },
  ) {
    const fb = new FormBuilder();
    if (params.reset) {
      issue.todos = issue.todos || [];
      issue.links = this.normalizeIssueLinks(issue.links);
      issue.attachments = issue.attachments ?? [];
      issue.time_logs = issue.time_logs ?? [];
      issue.time_logged = issue.time_logged ?? 0;
      issue.completion = issue.completion ?? 0;
      this.issueForm.reset(issue, { emitEvent: params.emitEvent });
    } else {
      const patch: Issue = { ...issue };
      if (issue.links !== undefined) {
        patch.links = this.normalizeIssueLinks(issue.links);
      }
      this.issueForm.patchValue(patch, { emitEvent: params.emitEvent });
    }
    if (issue.todos) {
      this.issueForm.controls.todos.clear();
      for (const v of issue.todos) {
        this.issueForm.controls.todos.push(
          fb.group({
            is_done: fb.control(v.is_done),
            description: fb.control(v.description),
          }),
        );
      }
    }
  }
}
export interface IssueFlags {
  manual: boolean;
  notPlanning: boolean;
  notPosted: boolean;
  canDrag: boolean;
  canDragManual: boolean;
  offset: boolean;
  noAssignee: boolean;
}
