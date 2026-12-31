import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { defer, Subject } from 'rxjs';
import { injectIssueUpdates, refreshOn } from './issue-updates';
import { RwWebsocketService } from './websocket.service';

describe('visible task queries', () => {
  it('listens before the first response, coalesces an in-flight burst and cancels on destruction', () => {
    const events = new Subject<void>(),
      calls: Subject<string>[] = [];
    const source = defer(() => {
      const result = new Subject<string>();
      calls.push(result);
      return result;
    });
    const seen: string[] = [];
    const sub = source.pipe(refreshOn(events)).subscribe((v) => seen.push(v));
    for (let i = 0; i < 100; i++) events.next();
    expect(calls).toHaveLength(1);
    calls[0].next('original');
    calls[0].complete();
    expect(calls).toHaveLength(2);
    calls[1].next('updated');
    expect(seen).toEqual(['original', 'updated']);
    sub.unsubscribe();
    expect(calls[1].observed).toBe(false);
    expect(events.observed).toBe(false);
  });

  it('pauses detached routes, keeps a page under the panel and catches up on reattach', () => {
    jest.useFakeTimers();
    try {
      const page = { snapshot: { routeConfig: {} }, children: [] };
      const root = { children: [page] };
      const events = new Subject<NavigationEnd>();
      const live = new Subject<void>();
      const watchIssues = jest.fn(() => live);
      TestBed.configureTestingModule({
        providers: [
          { provide: ActivatedRoute, useValue: page },
          { provide: Router, useValue: { routerState: { root }, events } },
          { provide: RwWebsocketService, useValue: { watchIssues } },
        ],
      });
      const listen = TestBed.runInInjectionContext(() => injectIssueUpdates());
      const reload = jest.fn();
      const sub = listen().subscribe(reload);
      expect(watchIssues).toHaveBeenCalledWith(['*']);
      root.children = [page, { ...page }];
      events.next(new NavigationEnd(1, '/board', '/board'));
      live.next();
      live.next();
      jest.advanceTimersByTime(250);
      expect(reload).toHaveBeenCalledTimes(1);
      root.children = [{ ...page }];
      events.next(new NavigationEnd(2, '/dashboard', '/dashboard'));
      expect(live.observed).toBe(false);
      root.children = [page];
      events.next(new NavigationEnd(3, '/board', '/board'));
      expect(live.observed).toBe(true);
      expect(reload).toHaveBeenCalledTimes(2);
      sub.unsubscribe();
      expect(events.observed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
