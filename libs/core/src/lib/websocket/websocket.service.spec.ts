import { TestBed } from '@angular/core/testing';

import { IssueEvent } from './websocket.model';
import { RwWebsocketService } from './websocket.service';

describe('RwWebsocketService', () => {
  let service: RwWebsocketService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RwWebsocketService],
    });
    service = TestBed.inject(RwWebsocketService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('onIssueEvent', () => {
    function listen(ids: string[]): {
      received: IssueEvent[];
      errors: unknown[];
    } {
      const received: IssueEvent[] = [];
      const errors: unknown[] = [];
      service.onIssueEvent(ids).subscribe({
        next: (e) => received.push(e),
        error: (err) => errors.push(err),
      });
      return { received, errors };
    }

    const base = {
      type: 'issue_update' as const,
      container: 'c1',
      user: 'u1',
    };

    it('does not error when issues is null and still matches container', () => {
      const { received, errors } = listen(['c1']);
      service.issue.next({ ...base, issues: null } as unknown as IssueEvent);
      expect(errors).toEqual([]);
      expect(received).toHaveLength(1);
    });

    it('does not error when issues is omitted', () => {
      const { received, errors } = listen(['i1']);
      service.issue.next({ ...base } as unknown as IssueEvent);
      expect(errors).toEqual([]);
      expect(received).toEqual([]);
    });

    it('matches by issue id when issues is an array', () => {
      const { received, errors } = listen(['i1']);
      service.issue.next({ ...base, issues: ['i1'] });
      expect(errors).toEqual([]);
      expect(received).toHaveLength(1);
    });
  });
  it('keeps each table and dashboard subscription until its own panel closes', () => {
    const send = jest
      .spyOn(service, 'send')
      .mockImplementation(() => undefined);
    const a = Symbol(),
      b = Symbol();
    service.pushId('issuelist', 'dashboard');
    service.trackList(a, ['project', 'shared']);
    service.trackList(b, ['profile', 'shared']);
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: false,
      revision: expect.any(Number),
      ids: ['dashboard', 'profile', 'project', 'shared'],
    });
    service.trackList(b, []);
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: false,
      revision: expect.any(Number),
      ids: ['dashboard', 'project', 'shared'],
    });
    service.trackList(a, []);
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: false,
      revision: expect.any(Number),
      ids: ['dashboard'],
    });
  });

  it('combines page and panel scopes and tracks only active consumers', () => {
    const send = jest.spyOn(service, 'send');
    const first = service.watchIssues().subscribe();
    const other = service.watchIssues().subscribe();
    expect(send).toHaveBeenCalledTimes(1);
    const task = service.watchIssues(['id'], false).subscribe();
    expect(send).toHaveBeenLastCalledWith(
      'view',
      expect.objectContaining({ projects: true, ids: ['id'] }),
    );
    first.unsubscribe();
    expect(send).toHaveBeenCalledTimes(2);
    task.unsubscribe();
    expect(send).toHaveBeenLastCalledWith(
      'view',
      expect.objectContaining({ projects: true, ids: [] }),
    );
    other.unsubscribe();
    expect(send).toHaveBeenLastCalledWith(
      'view',
      expect.objectContaining({ projects: false, ids: [] }),
    );
    expect(service.viewIDs.size).toBe(0);
  });

  it('replays the view after reconnect and refreshes once only after the latest acknowledgement', () => {
    const original = globalThis.WebSocket;
    Object.assign(globalThis, {
      WebSocket: class {
        close() {
          /* test connection */
        }
      },
    });
    try {
      const notify = jest.fn();
      const send = jest.spyOn(service, 'send');
      jest.spyOn(service, 'websocketDisconnected').mockImplementation(() => {
        service.displayDisconnected = true;
      });
      jest.spyOn(service, 'websocketConnected').mockImplementation(() => {
        service.displayDisconnected = false;
      });
      service.create();
      const scope = service.watchIssues().subscribe(notify);
      service.subject.connectionStatus.next(true);
      service.subject.next({ type: 'view_ready', data: 2 });
      expect(notify).toHaveBeenCalledTimes(1);
      service.subject.connectionStatus.next(false);
      const task = service.watchIssues(['t'], false).subscribe();
      service.subject.connectionStatus.next(true);
      expect(send).toHaveBeenLastCalledWith(
        'view',
        expect.objectContaining({ revision: 4, projects: true, ids: ['t'] }),
      );
      task.unsubscribe();
      service.subject.next({ type: 'view_ready', data: 4 });
      expect(notify).toHaveBeenCalledTimes(1);
      service.subject.next({ type: 'view_ready', data: 5 });
      service.subject.next({ type: 'view_ready', data: 5 });
      expect(notify).toHaveBeenCalledTimes(2);
      scope.unsubscribe();
      service.subject.complete();
    } finally {
      Object.assign(globalThis, { WebSocket: original });
    }
  });
});
