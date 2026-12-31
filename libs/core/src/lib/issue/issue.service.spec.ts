import { Location } from '@angular/common';
import { inject, TestBed } from '@angular/core/testing';

import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, firstValueFrom, of, Subject, throwError } from 'rxjs';
import { RwAlertService, RwToastService } from '@renwu/components';
import { RwUserService } from '../user/user.service';
import { Status } from '../settings/dictionary.model';
import { RwContainerService } from '../container/container.service';
import { RwDataService } from '../data/data.service';
import { RwSettingsService } from '../settings/settings.service';
import { RwWebsocketService } from '../websocket/websocket.service';
import { RwIssueService } from '../issue/issue.service';

describe('RwIssueService', () => {
  let settingsService: {
    user: { last_used_container?: { id: string; key?: string; title?: string } };
  };
  let containerService: {
    getContainerByKey: jest.Mock;
    getIssueTemplate: jest.Mock;
    getGlobalIssueDefaults: jest.Mock;
  };
  let issueEvents: Subject<{ type: string; issues?: string[] }>;
  let getIssue: jest.Mock;

  beforeEach(() => {
    settingsService = {
      user: {
        last_used_container: {
          id: 'c-last',
          key: 'LAST',
          title: 'Last project',
        },
      },
    };
    containerService = {
      getContainerByKey: jest.fn().mockReturnValue(of(null)),
      getIssueTemplate: jest.fn().mockResolvedValue({
        type: { id: 't1' },
        priority: { id: 'p1' },
        status: { id: 's1' },
        container: { id: 'c-last', key: 'LAST', title: 'Last project' },
      }),
      getGlobalIssueDefaults: jest.fn().mockResolvedValue({
        type: { id: 't1' },
        priority: { id: 'p1' },
        status: { id: 's1' },
      }),
    };
    issueEvents = new Subject();
    getIssue = jest.fn();

    TestBed.configureTestingModule({
      providers: [
        RwIssueService,
        provideRouter([]),
        provideLocationMocks(),
        { provide: RwSettingsService, useValue: settingsService },
        { provide: RwContainerService, useValue: containerService },
        {
          provide: RwWebsocketService,
          useValue: {
            watchIssues: () => issueEvents.asObservable(),
            clearId: jest.fn(),
            pushId: jest.fn(),
            sendView: jest.fn(),
            user: new Subject(),
            issue: issueEvents,
            container: new Subject(),
            connections: new Subject(),
            workbot: new Subject(),
          },
        },
        {
          provide: RwDataService,
          useValue: {
            addIssue: jest.fn().mockReturnValue(
              of({ id: '1', key: 'LAST-1', container: settingsService.user.last_used_container }),
            ),
            getIssue,
            getIssueSnapshot: getIssue,
            addFavoriteIssue: jest.fn().mockReturnValue(of({ result: 'OK' })),
            deleteFavoriteIssue: jest.fn().mockReturnValue(of({ result: 'OK' })),
            addInIssueWatchers: jest.fn().mockReturnValue(of({ result: 'OK' })),
            changeStatusIssue: jest.fn().mockReturnValue(of({ result: 'OK' })),
            getIssueTransitions: jest.fn().mockReturnValue(of([])),
            saveIssue: jest.fn().mockReturnValue(of({})),
          },
        },
      ],
    });
  });

  it('should be created', inject(
    [RwIssueService],
    (service: RwIssueService) => {
      expect(service).toBeTruthy();
    },
  ));

  it('prefills last used container when opening new task outside a project', inject(
    [RwIssueService],
    async (service: RwIssueService) => {
      const issue = await service.initIssue({ key: 'new' } as never);
      expect(issue.container).toEqual({
        id: 'c-last',
        key: 'LAST',
        title: 'Last project',
      });
      expect(containerService.getIssueTemplate).toHaveBeenCalledWith('c-last');
    },
  ));

  it('applies board axes over project defaults only to the new task', async () => {
    const service = TestBed.inject(RwIssueService);
    const location = TestBed.inject(Location);
    const draftIssue = {
      id: 'new',
      container: { id: 'project' },
      status: { id: 'review' },
      assignes: [{ id: 'u1' }],
      labels: ['board'],
      milestones: [{ id: 'm1' }],
      title: 'not a board field',
    };
    location.go('/board/1(section:task/new)', '', { draftIssue });
    const next = firstValueFrom(service.issue);
    service.key.next('new');
    await next;
    expect(containerService.getIssueTemplate).toHaveBeenCalledTimes(1);
    expect(containerService.getIssueTemplate).toHaveBeenCalledWith('project');
    expect(service.issueForm.getRawValue()).toMatchObject({
      ...draftIssue, key: 'new', title: '', priority: { id: 'p1' }, type: { id: 't1' },
    });
    location.go('/(section:task/new)');
    const plain = firstValueFrom(service.issue);
    service.key.next('new');
    expect(await plain).toMatchObject({ assignes: [], status: { id: 's1' } });
  });

  it('remembers container after create', inject(
    [RwIssueService],
    async (service: RwIssueService) => {
      settingsService.user.last_used_container = undefined;
      service.issueForm.patchValue({
        id: 'new',
        title: 'Task',
        container: { id: 'c-new', key: 'NEW', title: 'New project' },
        estimated_time: 3600,
      });

      await new Promise<void>((resolve, reject) => {
        service.create().subscribe({
          next: () => resolve(),
          error: reject,
        });
      });

      expect(settingsService.user.last_used_container).toEqual({
        id: 'c-new',
        key: 'NEW',
        title: 'New project',
      });
    },
  ));

  describe('personal task controls', () => {
    let service: RwIssueService;
    let api: RwDataService;
    beforeEach(() => {
      service = TestBed.inject(RwIssueService);
      api = TestBed.inject(RwDataService);
      jest.spyOn(TestBed.inject(RwUserService), 'getId').mockReturnValue('me');
      service.patchIssue({ id: '1', key: 'P-1', fav_users: null });
      service.setPrevState();
    });
    it('handles omitted favorites and does not autosave unrelated edits', async () => {
      const seen: boolean[] = [];
      const sub = service.favorite.subscribe((v) => seen.push(v));
      service.patchIssue({ title: 'unsaved' });
      await firstValueFrom(service.setFavorite(true));
      await firstValueFrom(service.setFavorite(true));
      await firstValueFrom(service.setFavorite(false));
      expect(seen).toEqual([true, false]);
      expect(api.addFavoriteIssue).toHaveBeenCalledTimes(1);
      expect(api.deleteFavoriteIssue).toHaveBeenCalledTimes(1);
      expect(api.saveIssue).not.toHaveBeenCalled();
      expect(service.prevValue.value.title).not.toBe('unsaved');
      sub.unsubscribe();
    });
    it('does not remove other users or update the current issue on a failed or stale request', async () => {
      const before = ['other', 'me'];
      service.patchIssue({ fav_users: before });
      jest.mocked(api.deleteFavoriteIssue).mockReturnValueOnce(EMPTY);
      await firstValueFrom(service.setFavorite(false));
      expect(service.issueForm.controls.fav_users.value).toEqual([
        'other',
        'me',
      ]);
      const reply = new Subject<{ result: 'OK' }>();
      jest.mocked(api.deleteFavoriteIssue).mockReturnValueOnce(reply);
      const pending = firstValueFrom(service.setFavorite(false));
      service.patchIssue({ id: '2', fav_users: ['new', 'me'] });
      reply.next({ result: 'OK' });
      await pending;
      expect(before).toEqual(['other', 'me']);
      expect(service.issueForm.controls.fav_users.value).toEqual(['new', 'me']);
      expect(api.saveIssue).not.toHaveBeenCalled();
    });
    it('reflects watcher changes once and skips a redundant task update', async () => {
      getIssue.mockReturnValueOnce(of({ id: '1', watchers: [{ id: 'me' }] }));
      const seen: boolean[] = [];
      const sub = service.watchingSelf.subscribe((v) => seen.push(v));
      await firstValueFrom(service.toggleWatchingSelf());
      expect(seen).toEqual([true]);
      expect(api.addInIssueWatchers).toHaveBeenCalledWith('1');
      expect(api.saveIssue).not.toHaveBeenCalled();
      expect(service.prevValue.value.watchers).toEqual([{ id: 'me' }]);
      sub.unsubscribe();
    });
  });

  describe('status changes', () => {
    const from = { id: 'from', label: 'Open' } as Status;
    const to = { id: 'to', label: 'Done', completed: true } as Status;
    let service: RwIssueService;
    let api: RwDataService;
    let toast: RwToastService;
    beforeEach(() => {
      service = TestBed.inject(RwIssueService);
      api = TestBed.inject(RwDataService);
      toast = TestBed.inject(RwToastService);
      jest.spyOn(toast, 'success').mockImplementation(jest.fn());
      jest.spyOn(toast, 'error').mockImplementation(jest.fn());
      service.patchIssue({ id: '1', key: 'P-1', status: from });
      service.setPrevState();
      getIssue.mockReturnValue(of({ id: '1', status: from }));
    });
    it('sends just the chosen target to the transition endpoint', () => {
      service.changeIssueStatus(from, to);
      expect(api.changeStatusIssue).toHaveBeenCalledWith('1', to);
      expect(api.saveIssue).not.toHaveBeenCalled();
      expect(service.prevValue.value.status).toEqual(to);
      expect(toast.success).toHaveBeenCalledTimes(1);
    });
    it('rolls the field back on empty responses and errors, then allows another attempt', () => {
      const change = jest.mocked(api.changeStatusIssue);
      change
        .mockReturnValueOnce(EMPTY)
        .mockReturnValueOnce(throwError(() => new Error('failed')));
      for (let i = 0; i < 2; i++) {
        service.changeIssueStatus(from, to);
        expect(service.issueForm.controls.status.value).toEqual(from);
        expect(service.prevValue.value.status).toEqual(from);
        expect(toast.success).not.toHaveBeenCalled();
      }
      service.changeIssueStatus(from, to);
      expect(service.prevValue.value.status).toEqual(to);
      expect(change).toHaveBeenCalledTimes(3);
    });
    it('does not transition if validation is unavailable or a checklist is incomplete', () => {
      const alert = jest
        .spyOn(TestBed.inject(RwAlertService), 'alert')
        .mockReturnValue(of({ label: 'OK' }));
      getIssue.mockReturnValueOnce(EMPTY).mockReturnValueOnce(
        of({
          id: '1',
          status: from,
          todos: [{ is_done: false }],
        }),
      );
      service.changeIssueStatus(from, to);
      service.changeIssueStatus(from, to);
      expect(service.issueForm.controls.status.value).toEqual(from);
      expect(alert).toHaveBeenCalledTimes(1);
      expect(api.changeStatusIssue).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });
    it('ignores a late response after another issue is opened', () => {
      const late = new Subject<{ result: 'OK' }>();
      jest.mocked(api.changeStatusIssue).mockReturnValueOnce(late);
      service.changeIssueStatus(from, to);
      service.patchIssue({ id: '2', key: 'P-2', status: from });
      service.setPrevState();
      late.next({ result: 'OK' });
      late.complete();
      expect(service.issueForm.controls.status.value).toEqual(from);
      expect(service.prevValue.value.id).toBe('2');
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  it('reloads the issue from the API on websocket update', inject(
    [RwIssueService],
    async (service: RwIssueService) => {
      const first = {
        id: 'iss-1',
        key: 'VKVIDEO-1',
        description: 'old jira',
        status: { id: 's1' },
      };
      const next = {
        ...first,
        description: '## Цель\nAI spec',
      };
      getIssue.mockReturnValueOnce(of(first)).mockReturnValueOnce(of(next));

      const seen: string[] = [];
      const sub = service.issue.subscribe((issue) =>
        seen.push(String(issue.description ?? '')),
      );
      service.key.next('VKVIDEO-1');
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(seen).toEqual(['old jira']);

      issueEvents.next({ type: 'issue_update', issues: ['iss-1'] });
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(getIssue).toHaveBeenCalledTimes(2);
      expect(seen).toEqual(['old jira', '## Цель\nAI spec']);
      sub.unsubscribe();
    },
  ));

  it('keeps drafts intact, applies remote fields silently and handles deletion', async () => {
    jest.useFakeTimers();
    try {
      const service = TestBed.inject(RwIssueService);
      const data = TestBed.inject(RwDataService);
      const original = {
        id: 'a',
        key: 'Q-1',
        title: 'Before',
        description: 'Text',
        todos: [{ description: 'one', is_done: false }],
      };
      getIssue
        .mockReturnValueOnce(of(original))
        .mockReturnValue(
          of({ ...original, title: 'After', description: 'Remote', todos: [] }),
        );
      const removed = jest.fn();
      service.unavailable.subscribe(removed);
      const sub = service.issue.subscribe();
      service.key.next('Q-1');
      await jest.advanceTimersByTimeAsync(1);
      service.setEditing(true);
      service.patchIssue({ description: 'Local' });
      issueEvents.next({ type: 'issue_update', issues: ['a'] });
      issueEvents.next({ type: 'issue_update', issues: ['a'] });
      await jest.advanceTimersByTimeAsync(150);
      expect(getIssue).toHaveBeenCalledTimes(1);
      service.setEditing(false);
      expect(service.issueForm.getRawValue()).toMatchObject({
        title: 'After',
        description: 'Local',
        todos: [],
      });
      expect(service.prevValue.value.description).toBe('Text');
      expect(data.saveIssue).not.toHaveBeenCalled();
      issueEvents.next({ type: 'issue_delete', issues: ['a'] });
      expect(removed).toHaveBeenCalledTimes(1);
      expect(getIssue).toHaveBeenCalledTimes(2);
      sub.unsubscribe();
      expect(issueEvents.observed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not allow a delayed response to replace a new key or a new-task draft', async () => {
    jest.useFakeTimers();
    try {
      const service = TestBed.inject(RwIssueService);
      const late = new Subject();
      getIssue
        .mockReturnValueOnce(of({ id: 'a', key: 'Q-1', title: 'Before' }))
        .mockReturnValueOnce(late);
      const sub = service.issue.subscribe();
      service.key.next('Q-1');
      await jest.advanceTimersByTimeAsync(1);
      issueEvents.next({ type: 'issue_update', issues: ['a'] });
      await jest.advanceTimersByTimeAsync(120);
      expect(late.observed).toBe(true);
      service.key.next('new');
      await jest.advanceTimersByTimeAsync(1);
      expect(late.observed).toBe(false);
      expect(issueEvents.observed).toBe(false);
      expect(service.issueForm.controls.id.value).toBe('new');
      sub.unsubscribe();
    } finally {
      jest.useRealTimers();
    }
  });
});
