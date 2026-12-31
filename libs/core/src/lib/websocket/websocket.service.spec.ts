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
  it('coalesces overlapping registrations and removes only the closed panel', async () => {
    service.connected.next(true);
    const send = jest.spyOn(service, 'send');
    const a = service.watchIssues(['project', 'shared']).subscribe();
    const b = service.watchIssues(['profile', 'shared']).subscribe();
    const c = service.watchIssues().subscribe();
    const d = service.watchIssues().subscribe();
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: true,
      revision: 1,
      ids: ['profile', 'project', 'shared'],
    });
    c.unsubscribe();
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    b.unsubscribe();
    await Promise.resolve();
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: true,
      revision: 2,
      ids: ['project', 'shared'],
    });
    a.unsubscribe();
    d.unsubscribe();
    await Promise.resolve();
    expect(send).toHaveBeenLastCalledWith('view', {
      path: '',
      projects: false,
      revision: 3,
      ids: [],
    });
  });

  it('bounds large frames and invalidates overflow references without forwarding unrelated deletions', async () => {
    service.connected.next(true);
    const send = jest.spyOn(service, 'send');
    const ids = Array.from({ length: 320 }, (_, i) =>
      i.toString(16).padStart(24, '0'),
    );
    const sub = service.watchIssues(ids.slice(0, -1)).subscribe();
    const notify = jest.fn();
    const last = service.watchIssues(ids.slice(-1), false).subscribe(notify);
    await Promise.resolve();
    expect(JSON.stringify(send.mock.calls[0]).length).toBeLessThan(8192);
    expect(send).toHaveBeenCalledWith(
      'view',
      expect.objectContaining({ projects: true }),
    );
    service.issue.next({
      type: 'issue_delete',
      issues: [ids[0]],
      container: 'a',
      user: '',
    });
    expect(notify).toHaveBeenCalledWith(null);
    sub.unsubscribe();
    last.unsubscribe();
    await Promise.resolve();
  });

  it('replays the view after reconnect and refreshes once only after the latest acknowledgement', async () => {
    const original = globalThis.WebSocket;
    Object.assign(globalThis, {
      WebSocket: class {
        static OPEN = 1;
        readyState = 1;
        send = jest.fn();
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
      service.subject.connectionStatus.next(true);
      service.subject.next({ type: 'view_ready', data: 1 });
      const scope = service.watchIssues().subscribe(notify);
      await Promise.resolve();
      service.subject.next({ type: 'view_ready', data: 2 });
      expect(notify).toHaveBeenCalledTimes(1);
      const onDetail = jest.fn();
      const panel = service.watchIssues(['t'], false).subscribe(onDetail);
      await Promise.resolve();
      service.subject.next({ type: 'view_ready', data: 3 });
      expect(onDetail).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledTimes(1);
      service.subject.connectionStatus.next(false);
      await Promise.resolve();
      service.subject.connectionStatus.next(true);
      expect(send).toHaveBeenLastCalledWith(
        'view',
        expect.objectContaining({ revision: 4, projects: true, ids: ['t'] }),
      );
      panel.unsubscribe();
      await Promise.resolve();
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
