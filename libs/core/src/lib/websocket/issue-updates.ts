import { inject } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import {
  EMPTY,
  MonoTypeOperatorFunction,
  Observable,
  Subscription,
  auditTime,
  distinctUntilChanged,
  defer,
  filter,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { RwWebsocketService } from './websocket.service';

function contains(root: ActivatedRoute, target: ActivatedRoute): boolean {
  return (
    root === target || root.children.some((child) => contains(child, target))
  );
}

// The shell detaches cached routes without destroying their components.
// Keep the underlying page active while a panel is open, pause hidden pages,
// then refresh once when a cached page returns.
export function injectRouteActive(): Observable<boolean> {
  const route = inject(ActivatedRoute, { optional: true });
  const router = inject(Router, { optional: true });
  return route?.snapshot?.routeConfig && router?.events
    ? defer(() =>
        router.events.pipe(
          filter((event) => event instanceof NavigationEnd),
          map(() => contains(router.routerState.root, route)),
          startWith(contains(router.routerState.root, route)),
          distinctUntilChanged(),
        ),
      )
    : of(true);
}

export function injectIssueUpdates() {
  const socket = inject(RwWebsocketService);
  const visible = injectRouteActive();

  return (ids: string[] = ['*'], delay = 250): Observable<void> =>
    visible.pipe(
      switchMap((active, index) => {
        if (!active || !ids.length) return EMPTY;
        const changes = socket.watchIssues(ids).pipe(
          auditTime(delay),
          map((): void => undefined),
        );
        return index ? changes.pipe(startWith(undefined)) : changes;
      }),
    );
}

// Keep listening during HTTP requests. At most one trailing read is needed,
// even if hundreds of workbot events arrive while the first read is running.
export function refreshOn<T>(
  changes: Observable<unknown>,
): MonoTypeOperatorFunction<T> {
  return (source) =>
    new Observable<T>((subscriber) => {
      let busy = false;
      let pending = false;
      const subscriptions = new Subscription();
      const load = () => {
        if (subscriber.closed) return;
        if (busy) {
          pending = true;
          return;
        }
        busy = true;
        pending = false;
        subscriptions.add(
          source.subscribe({
            next: (value) => subscriber.next(value),
            error: (e: unknown) => subscriber.error(e),
            complete: () => {
              busy = false;
              if (pending) load();
            },
          }),
        );
      };
      subscriptions.add(
        changes.subscribe({
          next: load,
          error: (e: unknown) => subscriber.error(e),
        }),
      );
      load();
      return subscriptions;
    });
}
