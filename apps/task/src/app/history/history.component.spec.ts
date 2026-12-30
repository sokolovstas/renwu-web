import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  IssueChangeEvent,
  RwDataService,
  RwIssueService,
  RwSettingsService,
} from '@renwu/core';
import { EMPTY, of, throwError, Subject } from 'rxjs';

import { HistoryComponent } from './history.component';
import { createRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';

describe('HistoryComponent', () => {
  let component: HistoryComponent;
  let fixture: ComponentFixture<HistoryComponent>;

  let shell: ReturnType<typeof createRwIssueServiceShellMock>;

  beforeEach(() => {
    shell = createRwIssueServiceShellMock();
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [
        { provide: RwIssueService, useValue: shell.mock },
        { provide: RwSettingsService, useValue: { user: {} } },
        {
          provide: RwDataService,
          useValue: { getIssueEvents: jest.fn().mockReturnValue(of([])) },
        },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    });
    fixture = TestBed.createComponent(HistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps the full count, pages locally and resets the visible entries for a new issue', () => {
    const api = jest.mocked(TestBed.inject(RwDataService).getIssueEvents);
    const events = Array.from(
      { length: 14 },
      (_, i) =>
        ({
          id: String(i),
          type: 'issue_update',
          date: new Date(2026, 11, 29, 10, i).toISOString(),
        }) as IssueChangeEvent,
    );
    api.mockReturnValue(of(events));
    component.sections.reloadHistory.next('1');
    fixture.detectChanges();
    const root = fixture.nativeElement;
    const rendered = () => root.querySelectorAll('article').length;
    const more = () => root.querySelector('rw-button.more');
    expect(rendered()).toBe(6);
    expect(root.querySelector('h2 span').textContent).toBe('14');
    expect(root.querySelector('time').textContent.trim()).toBe('10:13');
    expect(root.querySelector('header strong')).toBeNull();
    more().click();
    fixture.detectChanges();
    expect(rendered()).toBe(12);
    expect(component.nextCount()).toBe(2);
    more().click();
    fixture.detectChanges();
    expect(rendered()).toBe(14);
    expect(more()).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
    shell.issue$.next({ ...shell.issue$.value, id: '2' });
    fixture.detectChanges();
    expect(rendered()).toBe(6);
    expect(api).toHaveBeenLastCalledWith('2');
  });

  it('distinguishes an empty timeline from a failed fetch and retries on demand', () => {
    const api = jest.mocked(TestBed.inject(RwDataService).getIssueEvents);
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    api.mockReturnValueOnce(EMPTY);
    component.sections.reloadHistory.next('1');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    api.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.nativeElement.querySelector('rw-button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    const response = new Subject<[]>();
    api.mockReturnValueOnce(response);
    fixture.nativeElement.querySelector('rw-button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeTruthy();
    response.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.events p')).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(4);
  });
});
