import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwIconComponent, RwButtonComponent } from '@renwu/components';
import { Component, ViewEncapsulation, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  RwPageComponent,
  RwPageWithSidebarComponent,
  RwSidebarService,
} from '@renwu/app-ui';
import {
  DestinationComponent,
  DestinationType,
  DestinationsComponent,
  MessageDestination,
  MessageInputComponent,
  MessageSubDestinationsComponent,
  MessageThreadComponent,
  RwMessageService,
} from '@renwu/messaging';

import {
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  Subject,
  catchError,
  forkJoin,
  timeout,
  defaultIfEmpty,
  startWith,
  switchMap,
} from 'rxjs';

@Component({
  selector: 'renwu-messenger-main',
  standalone: true,
  imports: [
    RwPageComponent,
    RwPageWithSidebarComponent,
    DestinationsComponent,
    MessageThreadComponent,
    MessageSubDestinationsComponent,
    MessageInputComponent,
    DestinationComponent,
    TranslocoPipe,
    RwButtonComponent,
    RwIconComponent,
  ],
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class MainComponent {
  messageService = inject(RwMessageService);
  sidebarService = inject(RwSidebarService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  readonly retry = new Subject<void>();
  readonly chat = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map((params) => params.get('destinationId')),
        distinctUntilChanged(),
      ),
      this.retry.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([value]) => {
        const [root, thread] = value?.split(':') ?? [];
        if (!root || root === '0') return of({ state: 'empty' as const });
        const unavailable = { state: 'failed' as const };
        return forkJoin({
          destination: this.messageService.getDestination(root),
          thread: thread
            ? this.messageService.getDestination(thread)
            : of(null),
        }).pipe(
          timeout({ first: 10000 }),
          map((result) => {
            const unavailableRoot =
              result.destination?.id !== root ||
              result.destination.type ===
                DestinationType.UNKNOWN_DESTINATION_TYPE;
            if (
              unavailableRoot ||
              (thread &&
                (result.thread?.id !== thread ||
                  result.thread.type ===
                    DestinationType.UNKNOWN_DESTINATION_TYPE))
            )
              return unavailable;
            return {
              state: 'ready' as const,
              destination: result.destination,
              thread: result.thread ?? result.destination,
            };
          }),
          defaultIfEmpty(unavailable),
          catchError(() => of(unavailable)),
          startWith({ state: 'loading' as const }),
        );
      }),
    ),
    { initialValue: { state: 'empty' as const } },
  );

  selectDestination(destination: MessageDestination) {
    this.router.navigate(['../', destination.id], {
      relativeTo: this.route,
    });
    this.sidebarService.scrollToMain();
  }
  selectSubDestination(destination: MessageDestination) {
    if (destination.rootDestination?.id) {
      this.router.navigate(
        ['../', `${destination.rootDestination.id}:${destination.id}`],
        {
          relativeTo: this.route,
        },
      );
    } else {
      this.router.navigate(['../', `${destination.id}`], {
        relativeTo: this.route,
      });
    }
  }
}
