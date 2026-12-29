import { TestBed } from '@angular/core/testing';
import { BacklogStat, RwDataService } from '@renwu/core';
import { of } from 'rxjs';
import { ProjectService } from '../project.service';
import { BacklogComponent } from './backlog.component';

describe('BacklogComponent', () => {
  function render(summary: BacklogStat['summary']) {
    TestBed.configureTestingModule({
      imports: [BacklogComponent],
      providers: [
        {
          provide: ProjectService,
          useValue: { currentProject: of({ id: 'p' }) },
        },
        {
          provide: RwDataService,
          useValue: {
            getBacklogStat: () => of({ summary, total_estimation: '3600' }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BacklogComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('excludes closed statuses from the chart, shares, table and empty list', () => {
    const page = render([
      { label: 'Open', closed: false, count: 1, estimate: 3600 },
      { label: 'Resolved', closed: false, count: 3, estimate: 90061 },
      { label: 'Closed', closed: true, count: 377, estimate: 86400 },
      { label: 'Archived', closed: true, count: 2, estimate: 60 },
      { label: 'Cancelled', closed: true, count: 0, estimate: 0 },
      { label: 'Waiting', closed: false, count: 0, estimate: 0 },
    ]);
    expect(page.textContent).not.toMatch(/Closed|Archived|Cancelled/);
    expect(page.querySelector('.donut strong').textContent).toBe('4');
    expect(page.querySelector('.remaining strong').textContent).toBe('1h');
    const rows = page.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Resolved');
    expect(rows[0].textContent).toContain('75%');
    expect(rows[0].textContent).toContain('1d 1h 1m 1s');
    const arcs = page.querySelectorAll('circle');
    expect(arcs).toHaveLength(2);
    expect(arcs[0].getAttribute('stroke-dasharray')).toBe('75 100');
    expect(arcs[1].getAttribute('stroke-dashoffset')).toBe('-75');
    expect(page.querySelector('details').open).toBe(false);
    expect(page.querySelector('li').textContent).toContain('Waiting');
  });

  it('keeps a status named Closed when its flag is off', () => {
    const page = render([
      { label: 'Closed', closed: false, count: 1, estimate: 0 },
      { label: 'Closed', closed: true, count: 10, estimate: 0 },
    ]);
    expect(page.querySelector('.donut strong').textContent).toBe('1');
    expect(page.querySelector('tbody').textContent).toContain('Closed');
  });

  it('shows the empty state when all statuses are closed', () => {
    const page = render([
      { label: 'Done', closed: true, count: 7, estimate: 0 },
    ]);
    expect(page.querySelector('p')).toBeTruthy();
    expect(page.querySelector('svg, table, details')).toBeNull();
  });

  it('keeps empty statuses accessible without drawing a zero-total chart', () => {
    const page = render([
      { label: 'Waiting', closed: false, count: 0, estimate: 0 },
    ]);
    expect(page.querySelector('svg')).toBeNull();
    expect(page.querySelector('table')).toBeNull();
    expect(page.querySelector('li').textContent).toContain('Waiting');
  });
});
