import { provideLocationMocks } from '@angular/common/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import {
  Issue,
  RwDataService,
  RwIssueService,
  RwUserService,
  RwWebsocketService,
  Status,
  WorkflowTransition,
} from '@renwu/core';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { DestinationType } from '../data/messages.model';
import { MessageDestination } from '../message-destination';
import { RwMessageService } from '../message.service';
import { DestinationComponent } from './destination.component';

describe('DestinationComponent', () => {
  let fixture: ComponentFixture<DestinationComponent>;
  let dataService: {
    getIssueTransitions: jest.Mock;
    changeStatusIssue: jest.Mock;
    getIssue: jest.Mock;
    getIssuesByIDBackgroundBuffered: jest.Mock;
  };
  let toast: { success: jest.Mock; error: jest.Mock };

  const openStatus = {
    id: 'open',
    label: 'Open',
    color: '#00f',
    symbol: 'OP',
  } as Status;
  const doneStatus = {
    id: 'done',
    label: 'Done',
    color: '#0f0',
    symbol: 'DN',
  } as Status;
  const issue: Issue = {
    id: 'issue-1',
    key: 'X-1',
    title: 'Task',
    status: openStatus,
  };

  function issueDestination(item: Issue): MessageDestination {
    return {
      type: DestinationType.ISSUE,
      id: item.id,
      isExternal: new BehaviorSubject(false),
      unreadCount: new BehaviorSubject(3),
      item: new BehaviorSubject(item),
      updateInfo: jest.fn(),
      info: {
        name: item.key,
        issue: item,
        destination: { type: DestinationType.ISSUE, id: item.id },
      },
    } as unknown as MessageDestination;
  }

  beforeEach(async () => {
    dataService = {
      getIssueTransitions: jest.fn().mockReturnValue(of([])),
      changeStatusIssue: jest.fn().mockReturnValue(of({})),
      getIssue: jest.fn().mockReturnValue(of(null)),
      getIssuesByIDBackgroundBuffered: jest.fn(),
    };
    toast = { success: jest.fn(), error: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [DestinationComponent],
      providers: [
        provideRouter([]),
        provideLocationMocks(),
        { provide: RwMessageService, useValue: {} },
        { provide: RwUserService, useValue: {} },
        { provide: RwDataService, useValue: dataService },
        {
          provide: RwIssueService,
          useValue: {
            issueForm: { getRawValue: () => ({}) },
            patchIssue: jest.fn(),
          },
        },
        { provide: RwToastService, useValue: toast },
        {
          provide: TranslocoService,
          useValue: { translate: (k: string) => k },
        },
      ],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(DestinationComponent);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('updates the task title and status without clearing unread messages', () => {
    jest.useFakeTimers();
    try {
      const ws = TestBed.inject(RwWebsocketService);
      const chat = issueDestination(issue);
      const updated = { ...issue, title: 'Moved', status: doneStatus };
      dataService.getIssuesByIDBackgroundBuffered
        .mockReturnValueOnce(of(updated))
        .mockReturnValueOnce(of(null));
      fixture.componentInstance.destination = chat;
      ws.issue.next({
        type: 'issue_transition',
        issues: [issue.id],
        container: 'c',
        user: '',
      });
      jest.advanceTimersByTime(260);
      expect(chat.item.value).toEqual(updated);
      expect(chat.unreadCount.value).toBe(3);
      ws.resync.next();
      jest.advanceTimersByTime(260);
      expect(chat.item.value).toBeNull();
      expect(chat.info.name).toBe('');
      expect(chat.updateInfo).not.toHaveBeenCalled();
      fixture.destroy();
      expect(ws.issue.observed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('loads transitions for an issue header', async () => {
    const transitions: WorkflowTransition[] = [
      { label: 'Done', step: openStatus, to: doneStatus },
    ];
    dataService.getIssueTransitions.mockReturnValue(of(transitions));
    fixture.componentInstance.showStatusActions = true;
    fixture.componentInstance.destination = issueDestination(issue);

    await expect(
      firstValueFrom(fixture.componentInstance.transitions$),
    ).resolves.toEqual(transitions);
    expect(dataService.getIssueTransitions).toHaveBeenCalledWith('issue-1');
  });

  it('does not load transitions in the sidebar list', async () => {
    fixture.componentInstance.showStatusActions = false;
    fixture.componentInstance.destination = issueDestination(issue);

    await expect(
      firstValueFrom(fixture.componentInstance.transitions$),
    ).resolves.toEqual([]);
    expect(dataService.getIssueTransitions).not.toHaveBeenCalled();
  });

  it('keeps a late workflow response on the original chat', async () => {
    const chat = issueDestination(issue);
    const next = issueDestination({ ...issue, id: 'other' });
    fixture.componentInstance.destination = chat;
    dataService.getIssue.mockReturnValue(of({ ...issue, status: doneStatus }));
    const pending = fixture.componentInstance.transit(issue, {
      label: 'Done',
      step: openStatus,
      to: doneStatus,
    });
    fixture.componentInstance.destination = next;
    await pending;
    expect(chat.item.value).toMatchObject({ status: doneStatus });
    expect(next.item.value).toMatchObject({ id: 'other', status: openStatus });
  });

  it('transits an issue and refreshes the destination', async () => {
    const fresh: Issue = { ...issue, status: doneStatus };
    dataService.getIssue.mockReturnValue(of(fresh));
    const dest = issueDestination(issue);
    fixture.componentInstance.showStatusActions = true;
    fixture.componentInstance.destination = dest;
    const t: WorkflowTransition = {
      label: 'Done',
      step: openStatus,
      to: doneStatus,
    };

    await fixture.componentInstance.transit(issue, t);

    expect(dataService.changeStatusIssue).toHaveBeenCalledWith(
      'issue-1',
      doneStatus,
    );
    expect(dataService.getIssue).toHaveBeenCalledWith('issue-1');
    expect(dest.item.getValue()).toEqual(fresh);
    expect(toast.success).toHaveBeenCalled();
  });
});
