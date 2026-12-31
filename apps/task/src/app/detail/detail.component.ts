import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  HostListener,
  OnDestroy,
  effect,
  signal,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwSidebarService } from '@renwu/app-ui';
import {
  RwAlertService,
  RwButtonComponent,
  RwSelectComponent,
  RwTextInputComponent,
  RwTimePickerComponent,
  RwToastService,
  RwTooltipDirective,
} from '@renwu/components';
import {
  Issue,
  RwDataService,
  RwInstanceAccess,
  RwFormatUserPipe,
  RwIssueService,
  RwSettingsService,
  StateService,
} from '@renwu/core';
import {
  DestinationType,
  MessageInputComponent,
  MessageThreadComponent,
  RwMessageService,
} from '@renwu/messaging';
import {
  combineLatest,
  defaultIfEmpty,
  distinctUntilChanged,
  filter,
  firstValueFrom,
  from,
  map,
  merge,
  of,
  shareReplay,
  startWith,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { fromFetch } from 'rxjs/fetch';
import { TaskDetailFieldSettingsComponent } from '../task-detail-layout/task-detail-field-settings.component';
import { TaskDetailVisibilityService } from '../task-detail-layout/task-detail-visibility.service';
import { TaskSectionDataService } from '../task-sections/task-section-data.service';
import { registerTaskSectionElements } from '../task-sections/register-task-section-elements';
import {
  computeTaskSectionCounts,
  subtaskCount,
  TaskSectionCounts,
} from '../task-sections/task-section-counts';
import {
  resolveSectionMeta,
  TaskLayoutConfig,
  TaskSectionConfig,
} from '../task-sections/task-section.model';
import { SectionWrapperComponent } from '../section-wrapper/section-wrapper.component';

@Component({
  selector: 'renwu-task-detail',
  standalone: true,
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    RwTextInputComponent,
    RwTimePickerComponent,
    RwButtonComponent,
    RwSelectComponent,
    MessageThreadComponent,
    MessageInputComponent,
    RwFormatUserPipe,
    RwTooltipDirective,
    TranslocoPipe,
    SectionWrapperComponent,
    TaskDetailFieldSettingsComponent,
  ],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
  // The visibility signal subscribes to the open task until its provider dies.
  providers: [TaskDetailVisibilityService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailComponent implements OnDestroy {
  route = inject(ActivatedRoute);
  cd = inject(ChangeDetectorRef);
  router = inject(Router);
  environmentInjector = inject(EnvironmentInjector);
  issueService = inject(RwIssueService);
  messageServce = inject(RwMessageService);
  toastService = inject(RwToastService);
  alertService = inject(RwAlertService);
  dataService = inject(RwDataService);
  readonly access = inject(RwInstanceAccess);
  stateService = inject(StateService);
  sidebarService = inject(RwSidebarService);
  destroy = inject(DestroyRef);
  transloco = inject(TranslocoService);
  settingsService = inject(RwSettingsService);
  taskLayout = inject(TaskDetailVisibilityService);

  fieldSettingsOpen = signal(false);
  jiraBusy = signal(false);
  favoriteBusy = signal(false);
  watchBusy = signal(false);
  creating = signal(false);
  /** Active section tab element tag; null = panel collapsed. */
  activeSection = signal<string | null>(null);
  private savedJiraKey = '';
  private jiraLinkIssueId = '';
  private activeSectionBootstrapped = false;

  jiraKeyControl = new FormControl('', { nonNullable: true });

  /** Enables Create when form is valid or a Jira key is provided for import. */
  createEnabled = merge(
    this.issueService.issueForm.statusChanges.pipe(
      startWith(this.issueService.issueForm.status),
    ),
    this.jiraKeyControl.valueChanges.pipe(startWith(this.jiraKeyControl.value)),
  ).pipe(
    map(() => {
      const jiraKey = (this.jiraKeyControl.value || '').trim();
      if (this.access.jira() && jiraKey) {
        return true;
      }
      return this.issueService.issueForm.valid;
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly resolveSectionMeta = resolveSectionMeta;

  jiraLink = this.issueService.issue.pipe(
    map((issue) => issue?.external_links?.['jira'] || ''),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  thread = this.issueService.issue.pipe(
    distinctUntilChanged((a, b) => a?.id === b?.id),
    switchMap((t) =>
      t?.id && t?.id !== 'new'
        ? this.messageServce.getDestination(t.id, DestinationType.ISSUE)
        : of(null),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  @ViewChild('title')
  titleInput: RwTextInputComponent;

  @ViewChild('title', { read: ElementRef })
  titleEl: ElementRef<HTMLElement>;

  private readonly layoutRefresh$ = merge(
    this.issueService.issue,
    this.issueService.issueForm.valueChanges.pipe(startWith(null)),
    this.settingsService.user.updated,
  );

  /** Full ordered sections from `task.json` (after registering custom elements). */
  readonly sectionsConfig = fromFetch('assets/task.json').pipe(
    switchMap((v) => from(v.json() as Promise<TaskLayoutConfig>)),
    switchMap((cfg) => {
      const sorted = [...(cfg.sections ?? [])].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0),
      );
      const tags = sorted.map((s) => s.element);
      return from(
        registerTaskSectionElements(this.environmentInjector, tags),
      ).pipe(map(() => sorted));
    }),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  sections = combineLatest([this.sectionsConfig, this.layoutRefresh$]).pipe(
    map(([sorted]) => this.taskLayout.filterSections(sorted)),
    distinctUntilChanged(
      (prev, next) =>
        prev.length === next.length &&
        prev.every(
          (section, index) => section.element === next[index]?.element,
        ),
    ),
    tap((visible) => {
      this.syncActiveSection(visible);
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private readonly sectionData = inject(TaskSectionDataService);

  private readonly activeSection$ = toObservable(this.activeSection);

  /** No count endpoint: subscribe to the full history only after the first visit per issue. */
  private readonly historyTotal$ = this.sectionData.issueId$.pipe(
    switchMap(() =>
      this.activeSection$.pipe(
        filter((element) => element === 'renwu-task-history'),
        take(1),
        switchMap(() => this.sectionData.history$),
        map((result) => result.data?.length ?? 0),
        startWith(0),
      ),
    ),
  );

  sectionCounts = combineLatest([
    this.issueService.issueForm.valueChanges.pipe(startWith(null)),
    this.issueService.issue,
    this.issueService.pendingSubtasks.pipe(startWith([])),
    this.sectionData.children$,
    this.sectionData.documents$,
    this.sectionData.customFields$,
    this.historyTotal$,
  ]).pipe(
    map(([, issue, pending, children, documents, custom, historyTotal]) =>
      // The form is populated before the tab strip subscribes, sometimes silently.
      computeTaskSectionCounts(
        this.issueService.issueForm.getRawValue(),
        issue,
        {
          pendingSubtasks: pending?.length ?? 0,
          loadedChildsTotal:
            children.state === 'ready'
              ? subtaskCount(children.data)
              : undefined,
          documentsTotal: documents.data?.length,
          externalLinks: custom.linkCount,
          historyTotal,
        },
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  sectionCount(
    counts: TaskSectionCounts | null | undefined,
    element: string,
  ): number {
    return counts?.[element] ?? 0;
  }

  selectSection(element: string): void {
    this.activeSection.update((current) =>
      current === element ? null : element,
    );
  }

  private syncActiveSection(visible: TaskSectionConfig[]): void {
    const tags = visible.map((s) => s.element);
    const current = this.activeSection();
    if (!tags.length) {
      this.activeSection.set(null);
      return;
    }
    if (!this.activeSectionBootstrapped) {
      this.activeSectionBootstrapped = true;
      this.activeSection.set(tags[0]);
      return;
    }
    if (current && !tags.includes(current)) {
      this.activeSection.set(tags[0]);
    }
  }

  moveSection(event: KeyboardEvent, sections: TaskSectionConfig[]): void {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      !sections.length
    )
      return;
    const tabList = event.currentTarget as HTMLElement;
    const tabs = tabList.querySelectorAll<HTMLElement>('[role="tab"]');
    const index = Array.from(tabs).findIndex((tab) => tab === event.target);
    if (index < 0) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % sections.length;
        break;
      case 'ArrowLeft':
        next = (index + sections.length - 1) % sections.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = sections.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.activeSection.set(sections[next].element);
    tabs[next]?.focus({ preventScroll: true });
    tabList.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  @ViewChild('taskBody') taskBody?: ElementRef<HTMLElement>;
  constructor() {
    effect(() => {
      if (this.jiraBusy() || this.creating())
        this.jiraKeyControl.disable({ emitEvent: false });
      else if (this.jiraKeyControl.disabled)
        this.jiraKeyControl.enable({ emitEvent: false });
    });
    this.layoutRefresh$
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.cd.markForCheck());

    this.issueService.issue
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((t) => {
        this.sidebarService.currentTask.next(t);
        if (this.access.jira()) this.applyJiraKeyFromIssue(t);
      });

    this.issueService.unavailable
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.close());

    this.route.paramMap
      .pipe(
        map((m) => m.get('key')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((key) => {
        this.activeSectionBootstrapped = false;
        this.fieldSettingsOpen.set(false);
        if (this.taskBody) this.taskBody.nativeElement.scrollTop = 0;
        this.issueService.key.next(key);
      });
  }

  private applyJiraKeyFromIssue(issue: Issue | null | undefined): void {
    const id = issue?.id || '';
    if (!id || id === 'new') {
      this.jiraLinkIssueId = '';
      this.savedJiraKey = '';
      this.jiraKeyControl.setValue('', { emitEvent: false });
      this.jiraKeyControl.markAsPristine();
      return;
    }
    if (id !== this.jiraLinkIssueId) {
      this.jiraLinkIssueId = id;
      this.jiraKeyControl.markAsPristine();
    }
    const local = this.jiraKeyFromIssue(issue);
    if (!this.jiraKeyControl.dirty) {
      this.savedJiraKey = local;
      this.jiraKeyControl.setValue(local, { emitEvent: false });
      this.cd.markForCheck();
    }
    void this.refreshJiraLink(id);
  }

  private async refreshJiraLink(issueId: string): Promise<void> {
    try {
      const link = await firstValueFrom(
        this.dataService.jiraGetIssueLink(issueId).pipe(defaultIfEmpty(null)),
      );
      if (
        !link ||
        this.jiraLinkIssueId !== issueId ||
        this.jiraKeyControl.dirty
      ) {
        return;
      }
      const key = (link.jira_key || '').trim();
      this.savedJiraKey = key;
      this.jiraKeyControl.setValue(key, { emitEvent: false });
      this.jiraKeyControl.markAsPristine();
      this.cd.markForCheck();
    } catch {
      // Keep value from issue.keys / external_links.
    }
  }

  private jiraKeyFromIssue(issue: Issue | null | undefined): string {
    const keys = issue?.keys || [];
    const found = keys.find(
      (k) => typeof k === 'string' && k.startsWith('jira:'),
    );
    if (found) {
      return found.slice('jira:'.length);
    }
    const url = issue?.external_links?.['jira'] || '';
    const m = url.match(/\/browse\/([A-Z][A-Z0-9_]+-\d+)/i);
    return m?.[1]?.toUpperCase() || '';
  }
  @HostListener('focusin', ['$event'])
  trackEditor(event: FocusEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('renwu-messaging-input')) return;
    if (target.matches('input,textarea,[contenteditable=true]'))
      this.issueService.setEditing(true);
  }

  @HostListener('focusout')
  releaseEditor(): void {
    this.issueService.setEditing(false);
  }

  ngOnDestroy(): void {
    this.issueService.setEditing(false);
  }
  close() {
    this.sidebarService.closeSection();
  }

  @HostListener('document:keydown', ['$event'])
  onCreateShortcut(event: KeyboardEvent): void {
    if (event.key !== 'Enter') {
      return;
    }
    if (this.issueService.issueForm.getRawValue().id !== 'new') {
      return;
    }
    if (!this.canCreate()) {
      return;
    }

    const withModifier = event.metaKey || event.ctrlKey;
    if (withModifier) {
      event.preventDefault();
      void this.create(event.altKey);
      return;
    }

    // Plain Enter while the title is focused only blurs it (rw-text-input).
    // Create on the next Enter, once focus has left the title.
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.shiftKey ||
      this.isEventFromTitle(event.target) ||
      this.shouldIgnorePlainEnter(event.target)
    ) {
      return;
    }

    event.preventDefault();
    void this.create(false);
  }

  canCreate(): boolean {
    if (this.creating() || this.jiraBusy()) {
      return false;
    }
    const jiraKey = (this.jiraKeyControl.value || '').trim();
    if (this.access.jira() && jiraKey) {
      return true;
    }
    return this.issueService.issueForm.valid;
  }

  onJiraKeyEnter(): void {
    if (this.issueService.issueForm.getRawValue().id === 'new') {
      void this.create(false);
      return;
    }
    void this.saveJiraLink();
  }

  onJiraKeyBlur(): void {
    if (this.issueService.issueForm.getRawValue().id === 'new') {
      return;
    }
    void this.saveJiraLink();
  }

  async create(another: boolean) {
    if (!this.canCreate()) {
      return;
    }
    const jiraKey = (this.jiraKeyControl.value || '').trim();
    if (this.access.jira() && jiraKey) {
      await this.createFromJiraKey(jiraKey, another);
      return;
    }
    if (this.issueService.issueForm.invalid) {
      return;
    }
    this.creating.set(true);
    try {
      const issue = await firstValueFrom(this.issueService.create());
      if (!another) {
        this.router.navigate(['..', issue.key], { relativeTo: this.route });
      } else {
        this.titleInput.setFocus();
      }
      this.toastService.info(
        this.transloco.translate('task.issue-%issue.key%-created-successfully'),
      );
    } finally {
      this.creating.set(false);
      this.cd.markForCheck();
    }
  }

  private async createFromJiraKey(
    jiraKey: string,
    another: boolean,
  ): Promise<void> {
    this.creating.set(true);
    this.jiraBusy.set(true);
    try {
      const result = await firstValueFrom(
        this.dataService.jiraImportByKey(jiraKey).pipe(defaultIfEmpty(null)),
      );
      if (!result?.key) {
        return;
      }
      this.toastService.success(
        this.transloco.translate(
          result.created
            ? 'task.jira-import-created'
            : 'task.jira-import-existing',
        ),
      );
      if (!another) {
        this.router.navigate(['..', result.key], { relativeTo: this.route });
      } else {
        this.jiraKeyControl.setValue('', { emitEvent: false });
        this.jiraKeyControl.markAsPristine();
        this.titleInput?.setFocus();
      }
    } finally {
      this.creating.set(false);
      this.jiraBusy.set(false);
      this.cd.markForCheck();
    }
  }

  private isEventFromTitle(target: EventTarget | null): boolean {
    return (
      target instanceof Node && !!this.titleEl?.nativeElement?.contains(target)
    );
  }

  private shouldIgnorePlainEnter(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
      return false;
    }
    const el = target as HTMLElement;
    if (
      el.isContentEditable ||
      el.closest('[contenteditable="true"]') ||
      el.closest('.ProseMirror')
    ) {
      return true;
    }
    const tag = el.localName;
    if (tag === 'textarea' || tag === 'input') {
      return true;
    }
    return !!el.closest('rw-select, rw-button, rw-dropdown, rw-time-picker');
  }
  async remove() {
    const deleted = await firstValueFrom(this.issueService.delete());
    if (deleted) {
      this.sidebarService.closeSection();
    }
    return;
  }
  async setFavorite(value: boolean): Promise<void> {
    if (this.favoriteBusy()) return;
    this.favoriteBusy.set(true);
    try {
      await firstValueFrom(this.issueService.setFavorite(value));
    } finally {
      this.favoriteBusy.set(false);
    }
  }

  async toggleWatch(): Promise<void> {
    if (this.watchBusy()) return;
    this.watchBusy.set(true);
    try {
      await firstValueFrom(this.issueService.toggleWatchingSelf());
    } finally {
      this.watchBusy.set(false);
    }
  }

  toggleFieldSettingsPanel(): void {
    this.fieldSettingsOpen.update((open) => !open);
    if (this.fieldSettingsOpen() && this.taskBody)
      this.taskBody.nativeElement.scrollTop = 0;
  }

  openJiraLink(url: string): void {
    if (!url) {
      return;
    }
    globalThis.open(url, '_blank', 'noopener,noreferrer');
  }

  async saveJiraLink(): Promise<void> {
    if (!this.access.jira() || !this.jiraKeyControl.dirty) {
      return;
    }
    const issue = await firstValueFrom(this.issueService.issue);
    const id = issue?.id;
    if (!id || id === 'new' || this.jiraBusy()) {
      return;
    }
    const next = (this.jiraKeyControl.value || '').trim();
    if (next === this.savedJiraKey) {
      this.jiraKeyControl.markAsPristine();
      return;
    }
    this.jiraBusy.set(true);
    try {
      const link = await firstValueFrom(
        this.dataService
          .jiraSaveIssueLink(id, { jira_key: next })
          .pipe(defaultIfEmpty(null)),
      );
      if (link == null) {
        return;
      }
      this.savedJiraKey = link.jira_key || '';
      this.jiraKeyControl.setValue(this.savedJiraKey, { emitEvent: false });
      this.jiraKeyControl.markAsPristine();
      this.toastService.success(
        this.transloco.translate(
          this.savedJiraKey ? 'task.jira-link-saved' : 'task.jira-link-cleared',
        ),
      );
      this.issueService.key.next(issue.key || id);
    } finally {
      this.jiraBusy.set(false);
      this.cd.markForCheck();
    }
  }

  async syncFromJira(): Promise<void> {
    if (!this.access.jira()) return;
    const issue = await firstValueFrom(this.issueService.issue);
    const id = issue?.id;
    if (!id || id === 'new' || this.jiraBusy()) {
      return;
    }
    if (!issue.external_links?.['jira']) {
      return;
    }
    this.jiraBusy.set(true);
    try {
      const ok = await firstValueFrom(
        this.dataService.jiraImportIssue(id).pipe(defaultIfEmpty(null)),
      );
      if (ok == null) {
        return;
      }
      this.toastService.success(
        this.transloco.translate('task.jira-import-done'),
      );
      this.issueService.key.next(issue.key || id);
    } finally {
      this.jiraBusy.set(false);
      this.cd.markForCheck();
    }
  }

  async syncToJira(): Promise<void> {
    if (!this.access.jira()) return;
    const issue = await firstValueFrom(this.issueService.issue);
    const id = issue?.id;
    if (!id || id === 'new' || this.jiraBusy()) {
      return;
    }
    const mapped = !!issue.external_links?.['jira'];
    let createIfMissing = false;
    if (!mapped) {
      const confirm = await firstValueFrom(
        this.alertService.confirm(
          this.transloco.translate('task.jira-create-confirm-title'),
          this.transloco.translate('task.jira-create-confirm-text'),
          true,
          this.transloco.translate('task.create'),
          this.transloco.translate('core.cancel'),
        ),
      );
      if (!confirm?.affirmative) {
        return;
      }
      createIfMissing = true;
    }
    this.jiraBusy.set(true);
    try {
      const ok = await firstValueFrom(
        this.dataService
          .jiraExportIssue(id, createIfMissing)
          .pipe(defaultIfEmpty(null)),
      );
      if (ok == null) {
        return;
      }
      const warnings = (ok as { warnings?: string[] })?.warnings;
      if (Array.isArray(warnings)) {
        for (const w of warnings) {
          if (w) {
            this.toastService.warn(w);
          }
        }
      }
      this.toastService.success(
        this.transloco.translate(
          createIfMissing ? 'task.jira-create-done' : 'task.jira-export-done',
        ),
      );
      this.issueService.key.next(issue.key || id);
    } finally {
      this.jiraBusy.set(false);
      this.cd.markForCheck();
    }
  }
}
