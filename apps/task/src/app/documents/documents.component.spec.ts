import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwDataService, RwDocument } from '@renwu/core';
import { Subject, of, throwError } from 'rxjs';

import { TaskSectionDataService } from '../task-sections/task-section-data.service';
import { TaskDocumentsComponent } from './documents.component';
import { provideRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { provideTranslocoStub } from '../../testing/transloco-stub';

const sampleDoc: RwDocument = {
  id: 'doc-1',
  title: 'Grooming — результат',
  issue_id: '1',
  doc: { type: 'doc', content: [] },
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('TaskDocumentsComponent', () => {
  let component: TaskDocumentsComponent;
  let fixture: ComponentFixture<TaskDocumentsComponent>;
  let docsListDocuments: jest.Mock;

  function setup(): void {
    fixture = TestBed.createComponent(TaskDocumentsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    docsListDocuments = jest.fn().mockReturnValue(of([sampleDoc]));
    TestBed.configureTestingModule({
      imports: [TaskDocumentsComponent],
      providers: [
        provideTranslocoStub(),
        provideRwIssueServiceShellMock(),
        { provide: RwDataService, useValue: { docsListDocuments } },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    });
  });

  it('shares the documents used by the badge with the panel', () => {
    const observe = jest.fn();
    const sub = TestBed.inject(TaskSectionDataService).documents$.subscribe(
      observe,
    );
    setup();
    expect(docsListDocuments).toHaveBeenCalledTimes(1);
    expect(docsListDocuments).toHaveBeenCalledWith('1');
    expect(observe).toHaveBeenLastCalledWith({
      state: 'ready',
      data: [sampleDoc],
    });
    sub.unsubscribe();
  });

  it('distinguishes loading, a failed request and an empty result, and retries', () => {
    const response = new Subject<RwDocument[]>();
    docsListDocuments
      .mockReturnValueOnce(response)
      .mockReturnValueOnce(throwError(() => new Error('boom')))
      .mockReturnValueOnce(of([]));
    setup();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    fixture.nativeElement.querySelector('[role=alert] rw-button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    fixture.nativeElement.querySelector('[role=alert] rw-button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    expect(fixture.nativeElement.querySelector('p').textContent).toContain(
      'task.documents-empty',
    );
    expect(docsListDocuments).toHaveBeenCalledTimes(3);
  });

  it('links the document in a new tab', () => {
    setup();
    const link = fixture.nativeElement.querySelector('a');
    expect(link.getAttribute('href')).toBe('/document/doc-1');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });
  it('preselects this task for a new document', () => {
    setup();
    const openSpy = jest
      .spyOn(globalThis, 'open')
      .mockImplementation(() => null);
    fixture.nativeElement.querySelector('rw-button .button').click();
    expect(openSpy).toHaveBeenCalledWith(
      '/document?issue=1',
      '_blank',
      'noopener,noreferrer',
    );
    openSpy.mockRestore();
    component.refreshAfterCreate();
    component.refreshAfterCreate();
    expect(docsListDocuments).toHaveBeenCalledTimes(2);
  });
});
