import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Output,
  Input,
  OnChanges,
  SimpleChanges,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwIconComponent,
  RwToastService,
  RwTooltipDirective,
} from '@renwu/components';
import {
  AvatarComponent,
  injectIssueReference,
  Issue,
  MessageCounterComponent,
  RwDataService,
  RwIssueService,
  WorkflowTransition,
} from '@renwu/core';
import {
  Observable,
  EMPTY,
  distinctUntilChanged,
  map,
  tap,
  Subject,
  catchError,
  firstValueFrom,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { DestinationType } from '../data/messages.model';
import { MessageDestination } from '../message-destination';

@Component({
  selector: 'renwu-messaging-destination',
  standalone: true,
  imports: [
    RwIconComponent,
    AvatarComponent,
    MessageCounterComponent,
    RwButtonComponent,
    AsyncPipe,
    NgTemplateOutlet,
    RwTooltipDirective,
    TranslocoPipe,
  ],
  templateUrl: './destination.component.html',
  styleUrl: './destination.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DestinationComponent implements OnChanges {
  router = inject(Router);
  private readonly dataService = inject(RwDataService);
  private readonly issueService = inject(RwIssueService);
  private readonly toast = inject(RwToastService);
  private readonly transloco = inject(TranslocoService);
  private cd = inject(ChangeDetectorRef);

  @Input() active = false;
  @Output() readonly selected = new EventEmitter<MessageDestination>();
  update: Subject<boolean> = new Subject<boolean>();
  DestinationType = DestinationType;
  busy = false;

  constructor() {
    const reference = injectIssueReference();
    this.update
      .pipe(
        map(() => this.destination),
        distinctUntilChanged(),
        switchMap((chat) => {
          if (chat?.type !== DestinationType.ISSUE || !chat.id) return EMPTY;
          return reference(chat.id, chat.item.value).pipe(
            tap((issue) => {
              if (chat.item.value === issue) return;
              // Do not call updateInfo(): a task rename cannot reset counters,
              // message history, unread pulses or the last message timestamp.
              chat.info.issue = issue;
              chat.info.name = issue ? issue.key + ' · ' + issue.title : '';
              chat.isExternal.next(!!issue?.is_external);
              chat.item.next(issue);
              this.cd.markForCheck();
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  @Input()
  set destination(value: MessageDestination) {
    this._destination = value;
    this.update.next(true);
  }
  get destination(): MessageDestination {
    return this._destination;
  }
  _destination: MessageDestination;

  /** Transition buttons in the messenger header only — not the sidebar list. */
  @Input()
  showStatusActions = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['showStatusActions']) {
      this.update.next(true);
    }
  }

  transitions$: Observable<WorkflowTransition[]> = this.update.pipe(
    startWith(true),
    switchMap(() => {
      if (
        !this.showStatusActions ||
        this.destination?.type !== DestinationType.ISSUE
      ) {
        return of([] as WorkflowTransition[]);
      }
      return this.destination.item.pipe(
        switchMap((item) => {
          const issue = item as Issue;
          if (!issue?.id) {
            return of([] as WorkflowTransition[]);
          }
          return this.dataService
            .getIssueTransitions(issue.id)
            .pipe(catchError(() => of([] as WorkflowTransition[])));
        }),
      );
    }),
  );

  onUnreadClick() {
    this.destination.markreadAllUnread();
  }
  onPulseClick() {
    this.destination.markreadAllPulse();
  }

  async transit(issue: Issue, t: WorkflowTransition): Promise<void> {
    if (!issue?.id || !t?.to || this.busy) {
      return;
    }
    const chat = this.destination;
    this.busy = true;
    this.cd.markForCheck();
    try {
      await firstValueFrom(this.dataService.changeStatusIssue(issue.id, t.to));
      const fresh = await firstValueFrom(this.dataService.getIssue(issue.id));
      if (fresh?.id !== issue.id || chat?.type !== DestinationType.ISSUE) {
        this.toast.error(this.transloco.translate('core.failed-to-save-issue'));
        return;
      }
      chat.item.next(fresh);
      chat.info.issue = fresh;
      const loaded = this.issueService.issueForm?.getRawValue();
      if (loaded?.id === issue.id) {
        this.issueService.patchIssue({ status: fresh.status });
      }
      this.toast.success(
        this.transloco.translate('core.issue-saved-successfully'),
      );
    } catch {
      this.toast.error(this.transloco.translate('core.failed-to-save-issue'));
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }

  openIssue(issue: Issue) {
    this.router.navigate([{ outlets: { section: ['task', issue.id] } }]);
  }
}
