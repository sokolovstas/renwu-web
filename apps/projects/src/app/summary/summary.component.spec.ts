import { TestBed } from '@angular/core/testing';
import { RwContainerService, RwDataService } from '@renwu/core';
import { of } from 'rxjs';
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
        {
          provide: RwDataService,
          useValue: { getBacklogStat: () => of({ summary: [] }) },
        },
        {
          provide: RwContainerService,
          useValue: {
            getMilestones: () =>
              of([
                {
                  id: 'second',
                  title: 'Beta',
                  date: '2027-02-01',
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
            isMilestoneExceededDeadline: () => false,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SummaryComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const links = page.querySelectorAll<HTMLAnchorElement>('a.milestone');
    expect(links[0].href).toMatch(/milestone\/first$/);
    expect(links[0].querySelector('progress').position).toBe(0.5);
    expect(links[1].querySelector('progress').position).toBe(0.3);
  });
});
