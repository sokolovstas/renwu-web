import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import { RwToastService, RW_SELECT_MODELS } from '@renwu/components';
import {
  initSelectorModels,
  RwDataService,
  RwSettingsService,
  StateService,
} from '@renwu/core';
import { RwMessageService } from '@renwu/messaging';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { DetailComponent } from './detail.component';
import { TaskDetailVisibilityService } from '../task-detail-layout/task-detail-visibility.service';
import { TaskSectionConfig } from '../task-sections/task-section.model';
import { provideRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { provideTranslocoStub } from '../../testing/transloco-stub';

describe('DetailComponent', () => {
  let component: DetailComponent;
  let fixture: ComponentFixture<DetailComponent>;
  const fetchMock = jest.fn();

  beforeAll(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    delete (globalThis as { fetch?: typeof fetch }).fetch;
  });

  beforeEach(async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ sections: [] as TaskSectionConfig[] }),
    } as Response);

    const userUpdated = new Subject<void>();

    await TestBed.configureTestingModule({
      imports: [DetailComponent],
      providers: [
        provideTranslocoStub(),
        provideRwIssueServiceShellMock(),
        { provide: RW_SELECT_MODELS, useFactory: initSelectorModels },
        {
          provide: RwDataService,
          useValue: {
            getChildIssues: () => of({ childs: [] }),
            getIssueEvents: jest.fn().mockReturnValue(
              of([
                { id: 'a', type: 'issue_create' },
                { id: 'b', type: 'view' },
                { id: 'c', type: 'issue_update' },
              ]),
            ),
            docsListDocuments: () => of([]),
            jiraGetIssueLink: () => of(null),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ key: 'P-1' })),
          },
        },
        { provide: Router, useValue: { navigate: jest.fn() } },
        {
          provide: RwToastService,
          useValue: { info: jest.fn(), error: jest.fn(), success: jest.fn() },
        },
        {
          provide: RwMessageService,
          useValue: {
            getDestination: jest.fn().mockReturnValue(of(null)),
          },
        },
        {
          provide: RwSidebarService,
          useValue: {
            currentTask: new BehaviorSubject(null),
            closeSection: jest.fn(),
          },
        },
        { provide: StateService, useValue: {} },
        {
          provide: TaskDetailVisibilityService,
          useValue: {
            isVisible: (name: string) => name !== 'comments',
            filterSections: (sections: TaskSectionConfig[]) => sections ?? [],
          },
        },
        {
          provide: RwSettingsService,
          useValue: {
            user: {
              updated: userUpdated.asObservable(),
              isTaskDetailFieldVisible: () => true,
            },
          },
        },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(DetailComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads only visible history on first visit and keeps the count on other tabs', () => {
    const api = jest.mocked(TestBed.inject(RwDataService).getIssueEvents);
    const observer = jest.fn();
    const sub = component.sectionCounts.subscribe(observer);
    fixture.ngZone.run(() => TestBed.tick());
    expect(api).not.toHaveBeenCalled();
    component.selectSection('renwu-task-history');
    fixture.ngZone.run(() => TestBed.tick());
    expect(observer).toHaveBeenLastCalledWith(
      expect.objectContaining({ 'renwu-task-history': 2 }),
    );
    component.selectSection('renwu-task-description');
    fixture.ngZone.run(() => TestBed.tick());
    component.selectSection('renwu-task-history');
    fixture.ngZone.run(() => TestBed.tick());
    expect(api).toHaveBeenCalledTimes(1);
    sub.unsubscribe();
  });

  it('reads the loaded form on first subscription and reflects removals immediately', () => {
    // The strip is inside @if (issue | async). The initial reset precedes its subscription.
    const form = component.issueService.issueForm;
    const fb = new FormBuilder();
    form.controls.todos.push(
      fb.group({ is_done: fb.control<boolean>(false), description: 'Review' }),
    );
    const observer = jest.fn();
    const subscription = component.sectionCounts.subscribe(observer);
    expect(observer).toHaveBeenLastCalledWith(
      expect.objectContaining({ 'renwu-task-todo': 1 }),
    );
    form.controls.todos.clear();
    expect(observer).toHaveBeenLastCalledWith(
      expect.objectContaining({ 'renwu-task-todo': 0 }),
    );
    subscription.unsubscribe();
  });

  describe('create shortcuts', () => {
    let createSpy: jest.SpyInstance;

    beforeEach(() => {
      component.issueService.issueForm.patchValue({
        id: 'new',
        title: 'New task',
      });
      createSpy = jest.spyOn(component, 'create').mockResolvedValue(undefined);
    });

    function enterEvent(init: KeyboardEventInit = {}): KeyboardEvent {
      return new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        ...init,
      });
    }

    it('creates on Ctrl+Enter', () => {
      component.onCreateShortcut(enterEvent({ ctrlKey: true }));
      expect(createSpy).toHaveBeenCalledWith(false);
    });

    it('creates on Meta+Enter', () => {
      component.onCreateShortcut(enterEvent({ metaKey: true }));
      expect(createSpy).toHaveBeenCalledWith(false);
    });

    it('creates and adds another on Ctrl+Alt+Enter', () => {
      component.onCreateShortcut(enterEvent({ ctrlKey: true, altKey: true }));
      expect(createSpy).toHaveBeenCalledWith(true);
    });

    it('creates on plain Enter when title is not focused', () => {
      const event = enterEvent();
      Object.defineProperty(event, 'target', { value: document.body });
      component.onCreateShortcut(event);
      expect(createSpy).toHaveBeenCalledWith(false);
    });

    it('does not create on plain Enter from title', () => {
      const titleHost = document.createElement('div');
      const input = document.createElement('input');
      titleHost.appendChild(input);
      (
        component as unknown as { titleEl: { nativeElement: HTMLElement } }
      ).titleEl = { nativeElement: titleHost };
      const event = enterEvent();
      Object.defineProperty(event, 'target', { value: input });
      component.onCreateShortcut(event);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('does not create on plain Enter from an input', () => {
      const event = enterEvent();
      Object.defineProperty(event, 'target', {
        value: document.createElement('input'),
      });
      component.onCreateShortcut(event);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('does not create when form is not new', () => {
      component.issueService.issueForm.patchValue({ id: '1' });
      component.onCreateShortcut(enterEvent({ ctrlKey: true }));
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  it('moves focus and selection through the visible tabs from the keyboard', () => {
    const bar = document.createElement('div');
    const sections = ['first', 'second', 'last'].map((element) => ({
      element,
    }));
    bar.innerHTML = sections.map(() => '<button role="tab"></button>').join('');
    document.body.appendChild(bar);
    bar.scrollIntoView = jest.fn();
    bar.addEventListener('keydown', (e) => component.moveSection(e, sections));
    const tabs = bar.querySelectorAll('button');
    tabs[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    expect(component.activeSection()).toBe('last');
    expect(document.activeElement).toBe(tabs[2]);
    expect(bar.scrollIntoView).toHaveBeenCalledWith({
      block: 'nearest',
      inline: 'nearest',
    });
    tabs[2].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    expect(component.activeSection()).toBe('first');
    expect(document.activeElement).toBe(tabs[0]);
    bar.remove();
  });
  it('ignores a leftover Jira key when the integration is disabled', () => {
    component.jiraKeyControl.setValue('EXT-1');
    expect(component.canCreate()).toBe(component.issueService.issueForm.valid);
  });

  it('disables the reactive Jira field while a save is pending', () => {
    component.jiraBusy.set(true);
    fixture.ngZone.run(() => TestBed.tick());
    expect(component.jiraKeyControl.disabled).toBe(true);
    component.jiraBusy.set(false);
    fixture.ngZone.run(() => TestBed.tick());
    expect(component.jiraKeyControl.enabled).toBe(true);
  });
  it('closes the section outlet', () => {
    const sidebar = TestBed.inject(RwSidebarService);
    component.close();
    expect(sidebar.closeSection).toHaveBeenCalled();
  });
});
