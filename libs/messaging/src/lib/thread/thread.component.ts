import scrollmonitor, { ScrollMonitorContainer, Watcher } from 'scrollmonitor';

import {
  afterNextRender,
  AfterRenderRef,
  Injector,
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  Input,
  OnDestroy,
  Output,
  QueryList,
  ViewChildren,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent, RwIconComponent } from '@renwu/components';
import { Subject, merge, timeout, throwIfEmpty, finalize } from 'rxjs';
import { nextThreadScrollTop } from './thread-scroll';
import { takeUntil } from 'rxjs/operators';
import { DestinationType } from '../data/messages.model';
import { MessageItemComponent } from '../item/item.component';
import {
  MessageDestination,
  MessageDestinationInfo,
} from '../message-destination';
import { MessageItem } from '../message-item';
@Component({
  selector: 'renwu-messaging-thread',
  standalone: true,
  imports: [
    MessageItemComponent,
    RwButtonComponent,
    RwIconComponent,
    TranslocoPipe,
  ],
  templateUrl: './thread.component.html',
  styleUrl: './thread.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class MessageThreadComponent implements AfterViewInit, OnDestroy {
  private cd = inject(ChangeDetectorRef);

  DestinationType = DestinationType;

  private readonly injector = inject(Injector);
  private readonly destroy = new Subject<void>();
  private readonly detached = new Subject<void>();
  private openView?: AfterRenderRef;
  private watchView?: AfterRenderRef;
  private attached = false;
  protected failedPage?: 'prev' | 'next';

  @ViewChildren('scroller')
  scroller: QueryList<ElementRef>;

  @ViewChildren('loadPrev')
  loadPrev: QueryList<ElementRef>;

  @ViewChildren('loadNext')
  loadNext: QueryList<ElementRef>;

  @Input()
  scrollContainer: HTMLElement;

  @Input()
  autoload: boolean;

  @Input()
  pagesize = 30;

  @Input()
  @HostBinding('class.noscroll')
  noScroll = false;

  @Input()
  set destination(value: MessageDestination) {
    if (this._destination === value) return;
    this.detach();
    this._destination = value;
    if (!value?.id || value.id === 'new') return;
    this.openView = afterNextRender(
      () => {
        this.attached = true;
        value.show(this.pagesize);
        this.setDestination();
        this.setScrollWatchers();
        this.cd.markForCheck();
      },
      { injector: this.injector },
    );
  }
  get destination(): MessageDestination {
    return this._destination;
  }

  @Output()
  clickSubDestination = new EventEmitter<MessageDestination>();

  _destination: MessageDestination;

  leftMessagesBefore = 0;
  leftMessagesAfter = 0;
  loadingMessages: boolean;
  fromSidebar: boolean;
  messages: MessageItem[] = [];
  pinnedMessages: MessageItem[] = [];
  threadStartMessage: MessageItem;

  scrollMonitorContainer: ScrollMonitorContainer;
  scrollMonitorNextWatcher: Watcher;
  scrollMonitorPrevWatcher: Watcher;

  private detach() {
    this.openView?.destroy();
    this.detached.next();
    this.removeScrollWatchers();
    if (this.attached) this.destination.hide();
    this.attached = false;
    this.messages = [];
    this.pinnedMessages = [];
    this.threadStartMessage = undefined;
    this.leftMessagesBefore = this.leftMessagesAfter = 0;
    this.failedPage = undefined;
    this.loadingMessages = false;
  }

  ngOnDestroy() {
    this.detach();
    this.destroy.next();
    this.destroy.complete();
    this.detached.complete();
  }

  private setDestination() {
    const chat = this.destination;
    chat.leftBefore.pipe(takeUntil(this.detached)).subscribe((count) => {
      this.leftMessagesBefore = count;
      this.cd.markForCheck();
    });
    chat.leftAfter.pipe(takeUntil(this.detached)).subscribe((count) => {
      this.leftMessagesAfter = count;
      this.cd.markForCheck();
    });
    if (chat.type === DestinationType.MESSAGE)
      this.threadStartMessage = (chat.info as MessageDestinationInfo).message;
    chat.pinnedMessages.pipe(takeUntil(this.detached)).subscribe((messages) => {
      this.pinnedMessages = messages;
      this.cd.markForCheck();
    });
    chat.messages.pipe(takeUntil(this.detached)).subscribe((messages) => {
      const element = this.scroller.first?.nativeElement as HTMLElement;
      this.messages = messages;
      if (!element) return;
      const prevScrollHeight = element.scrollHeight,
        prevScrollTop = element.scrollTop;
      this.cd.detectChanges();
      if (!this.noScroll) {
        element.scrollTop = nextThreadScrollTop({
          action: chat.latestAction,
          savedScrollTop: chat.scrollTop,
          prevScrollHeight,
          prevScrollTop,
          nextScrollHeight: element.scrollHeight,
        });
      }
      this.setScrollWatchers();
    });
  }
  ngAfterViewInit() {
    merge(this.scroller.changes, this.loadPrev.changes, this.loadNext.changes)
      .pipe(takeUntil(this.destroy))
      .subscribe(() => this.setScrollWatchers());
  }
  private setScrollWatchers() {
    this.watchView?.destroy();
    this.watchView = afterNextRender(
      () => {
        this.watchView = undefined;
        this.removeScrollWatchers();
        if (!this.attached || !this.scroller.first) return;
        const element =
          this.scrollContainer || this.scroller.first.nativeElement;
        this.scrollMonitorContainer = scrollmonitor.createContainer(element);
        if (this.autoload) {
          if (this.loadPrev.first) {
            this.scrollMonitorPrevWatcher = this.scrollMonitorContainer.create(
              this.loadPrev.first.nativeElement,
            );
            this.scrollMonitorPrevWatcher.fullyEnterViewport(
              () => this.loadPage('prev', true),
              true,
            );
          }
          if (this.loadNext.first) {
            this.scrollMonitorNextWatcher = this.scrollMonitorContainer.create(
              this.loadNext.first.nativeElement,
            );
            this.scrollMonitorNextWatcher.fullyEnterViewport(
              () => this.loadPage('next', true),
              true,
            );
          }
        }
        this.cd.markForCheck();
      },
      { injector: this.injector },
    );
  }
  protected loadPage(direction: 'next' | 'prev', automatic = false) {
    if (
      !this.attached ||
      this.loadingMessages ||
      (automatic && this.failedPage)
    )
      return;
    const request =
      direction === 'prev'
        ? this.destination.loadPrev(this.pagesize)
        : this.destination.loadNext(this.pagesize);
    this.loadingMessages = true;
    this.failedPage = undefined;
    this.cd.markForCheck();
    request
      .pipe(
        timeout({ first: 10000 }),
        throwIfEmpty(),
        takeUntil(this.detached),
        finalize(() => {
          this.loadingMessages = false;
          this.cd.markForCheck();
        }),
      )
      .subscribe({
        error: () => {
          this.failedPage = direction;
        },
      });
  }
  onScroll() {
    if (this.messages.length > 0 && this.scrollMonitorContainer) {
      this.destination.setScroll(this.scroller.first.nativeElement.scrollTop);
    }
  }
  private removeScrollWatchers() {
    this.watchView?.destroy();
    this.watchView = undefined;
    if (this.scrollMonitorContainer) {
      this.scrollMonitorContainer.destroy();
      this.scrollMonitorContainer = undefined;
    }
    if (this.scrollMonitorPrevWatcher) {
      this.scrollMonitorPrevWatcher.destroy();
      this.scrollMonitorPrevWatcher = undefined;
    }
    if (this.scrollMonitorNextWatcher) {
      this.scrollMonitorNextWatcher.destroy();
      this.scrollMonitorNextWatcher = undefined;
    }
  }
  clickedSubDestination(destination: MessageDestination) {
    this.clickSubDestination.next(destination);
  }
}
