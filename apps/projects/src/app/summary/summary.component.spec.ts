import { TestBed } from '@angular/core/testing';
import {
  RwContainerService,
  RwDataService,
  RwWebsocketService,
} from '@renwu/core';
import { NEVER, of } from 'rxjs';
import { ProjectService } from '../project.service';
import { SummaryComponent } from './summary.component';

describe('SummaryComponent', () => {
  it('links milestones by date and falls back to task counts without time estimates', () => {
    TestBed.configureTestingModule({
      imports: [SummaryComponent],
      providers: [
        {
          provide: ProjectService,
          useValue: {
            currentProject: of({ id: 'p', key: 'P', title: 'Project' }),
          },
        },
        RwContainerService,
        { provide: RwWebsocketService, useValue: { container: NEVER, watchIssues: () => NEVER, resync: NEVER } },
        {
          provide: RwDataService,
          useValue: {
            getBacklogStat: () => of({ summary: [] }),
            getMilestones: () =>
              of([
                {
                  id: 'undated',
                  title: 'Unscheduled',
                  date: '0001-01-01T00:00:00Z',
                },
                { id: 'archived', title: 'Archived', archived: true },
                {
                  id: 'second',
                  title: 'Beta',
                  date: '2027-02-01',
                  date_calc: '2027-02-04',
                  childs_estimated_total: 100,
                  childs_estimated_resolved: 30,
                },
                {
                  id: 'first',
                  title: 'Alpha',
                  date: '2027-01-01',
                  childs_total: 4,
                  childs_resolved: 2,
                },
              ]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SummaryComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const links = page.querySelectorAll<HTMLAnchorElement>('a.milestone');
    expect(links).toHaveLength(3);
    expect(links[2].href).toMatch(/milestone\/undated$/);
    expect(links[2].querySelector('progress').position).toBe(0);
    expect(links[2].textContent).not.toContain('0001');
    expect(links[0].querySelector('.late')).toBeNull();
    expect(links[1].querySelector('.late')).not.toBeNull();
    expect(links[0].href).toMatch(/milestone\/first$/);
    expect(links[0].querySelector('progress').position).toBe(0.5);
    expect(links[1].querySelector('progress').position).toBe(0.3);
  });
});
