import { Location } from '@angular/common';
import { inject, TestBed } from '@angular/core/testing';

import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, firstValueFrom, of, Subject, throwError } from 'rxjs';
import { RwAlertService, RwToastService } from '@renwu/components';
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
            onIssueEvent: () => issueEvents.asObservable(),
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
});
