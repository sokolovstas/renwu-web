import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import {
  IssueTableService,
  ListOptions,
  RwDataService,
  RwQueryBuilderService,
  RwSearchService,
  RwWebsocketService,
} from '@renwu/core';
import { BehaviorSubject, of } from 'rxjs';
import { ListComponent } from './list.component';

describe('ListComponent', () => {
  let fixture: ComponentFixture<ListComponent>;

  beforeEach(async () => {
    const listOptions = new BehaviorSubject<ListOptions>(new ListOptions());
    await TestBed.configureTestingModule({
      imports: [ListComponent],
      providers: [
        provideRouter([]),
        {
          provide: RwSidebarService,
          useValue: { currentTask: new BehaviorSubject(null) },
        },
        {
          provide: RwDataService,
          useValue: {
            getSearchQuery: jest.fn().mockReturnValue(of(null)),
          },
        },
        {
          provide: RwWebsocketService,
          useValue: {
            clearId: jest.fn(),
            pushId: jest.fn(),
            sendView: jest.fn(),
            onIssueEvent: () => of({}),
          },
        },
      ],
    })
      .overrideComponent(ListComponent, {
        set: {
          template: '',
          imports: [],
          providers: [
            { provide: RwQueryBuilderService, useValue: {} },
            {
              provide: RwSearchService,
              useValue: {
                listOptions,
                setListOptions: jest.fn(),
                updateListOptions: jest.fn(),
                search: jest.fn().mockReturnValue(of({ issues: [] })),
                filterByBar: jest.fn(),
              },
            },
            {
              provide: IssueTableService,
              useValue: {
                watch: () => of({ state: 'ready', issues: [] }),
              },
            },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ListComponent);
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
});
