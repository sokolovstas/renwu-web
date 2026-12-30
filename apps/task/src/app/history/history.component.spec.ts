import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwDataService } from '@renwu/core';
import { EMPTY, of, throwError, Subject } from 'rxjs';

import { HistoryComponent } from './history.component';
import { provideRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';

describe('HistoryComponent', () => {
  let component: HistoryComponent;
  let fixture: ComponentFixture<HistoryComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [
        provideRwIssueServiceShellMock(),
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
