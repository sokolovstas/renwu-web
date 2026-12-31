import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, EMPTY, of, Subject } from 'rxjs';
import { RwSearchService } from '../search/search.service';
import { ListOptions } from '../search/sort.model';
import { RwWebsocketService } from '../websocket/websocket.service';
import { IssueListResult, IssueTableService } from './issue-table.service';

describe('Issue table updates', () => {
  function setup() {
    const listOptions = new BehaviorSubject(new ListOptions('project = A'));
    const events = new Subject<void>();
    const socket = {
      watchIssues: jest.fn().mockReturnValue(events),
    };
    const search = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        IssueTableService,
        { provide: RwWebsocketService, useValue: socket },
      ],
    });
    const service = TestBed.inject(IssueTableService);
    const results = service.watch({
      listOptions,
      search,
    } as unknown as RwSearchService);
    return { service, search, results, listOptions, socket, events };
  }

  it('shares one request, listens for matches from any visible project and releases them on close', () => {
    jest.useFakeTimers();
    try {
      const { results, search, socket, events, listOptions } = setup();
      search.mockReturnValue(
        of({
          issues: [
            { container: { id: 'a' } },
            { container: { id: 'a' } },
            { key: 'b' },
          ],
        }),
      );
      const first = results.subscribe();
      const second = results.subscribe();
      expect(socket.watchIssues).toHaveBeenLastCalledWith(['*']);
      expect(search).toHaveBeenCalledTimes(1);
      listOptions.next({ ...listOptions.value, group: { field: 'priority' } });
      expect(search).toHaveBeenCalledTimes(1);
      events.next();
      events.next();
      jest.advanceTimersByTime(150);
      expect(search).toHaveBeenCalledTimes(2);
      first.unsubscribe();
      expect(events.observed).toBe(true);
      second.unsubscribe();
      expect(events.observed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('populates an initially empty filter and continues after a failed refresh', () => {
    jest.useFakeTimers();
    try {
      const { results, search, events } = setup();
      search
        .mockReturnValueOnce(of({ issues: [] }))
        .mockReturnValueOnce(EMPTY)
        .mockReturnValue(of({ issues: [{ id: 'new' }] }));
      const values: IssueListResult[] = [];
      const sub = results.subscribe((v) => values.push(v));
      expect(values.at(-1)).toEqual({ state: 'ready', issues: [] });
      events.next();
      jest.advanceTimersByTime(150);
      expect(values.at(-1)?.state).toBe('failed');
      events.next();
      jest.advanceTimersByTime(150);
      expect(values.at(-1)).toEqual({
        state: 'ready',
        issues: [{ id: 'new' }],
      });
      sub.unsubscribe();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels obsolete requests, distinguishes an empty completion from an empty result and retries', () => {
    const { results, search, listOptions, service } = setup();
    const late = new Subject();
    search
      .mockReturnValueOnce(late)
      .mockReturnValueOnce(EMPTY)
      .mockReturnValue(of({ issues: null }));
    const states: IssueListResult[] = [];
    const subscription = results.subscribe((result) => states.push(result));
    expect(states.at(-1)?.state).toBe('loading');
    listOptions.next(new ListOptions('project = B'));
    expect(late.observed).toBe(false);
    expect(states.at(-1)?.state).toBe('failed');
    service.reload();
    expect(states.at(-1)).toEqual({ state: 'ready', issues: [] });
    listOptions.next(new ListOptions(''));
    expect(search).toHaveBeenCalledTimes(3);
    subscription.unsubscribe();
  });
});
