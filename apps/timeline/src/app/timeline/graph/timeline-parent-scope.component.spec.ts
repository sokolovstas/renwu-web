import { TestBed } from '@angular/core/testing';
import { buildTimelineParentScopeLayouts } from './parent-scope-layout';
import { TimelineParentScopeComponent } from './timeline-parent-scope.component';

describe('graph group headers', () => {
  it('renders the assignee in the first row but never repeats a dated bar title', () => {
    const dates = {
      date_start_calc: '2027-01-12T00:00:00Z',
      date_end_calc: '2027-02-05T00:00:00Z',
    };
    const layouts = buildTimelineParentScopeLayouts(
      [
        {
          id: 'a',
          type: 'group',
          title: 'Алексей Капленко',
          childs: [{ id: 'a1', ...dates }],
        },
        {
          id: 'b',
          type: 'group',
          title: 'Initiative',
          ...dates,
          childs: [{ id: 'b1', ...dates }],
        },
        { id: 'c', title: 'Task', childs: [{ id: 'c1', ...dates }] },
      ],
      {
        dateStart: new Date('2027-01-01'),
        scale: 8640,
        hours24InDay: true,
        issueRowHeightPx: 22,
        roadmapBandHeightPx: 0,
      },
    );
    const fixture = TestBed.createComponent(TimelineParentScopeComponent);
    fixture.componentRef.setInput('layout', layouts[0]);
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('.timeline-group-title');
    expect(header.textContent.trim()).toBe('Алексей Капленко');
    expect(header.style.lineHeight).toBe('20px');
    expect(layouts.slice(1).map((l) => l.groupTitle)).toEqual([
      undefined,
      undefined,
    ]);
  });
});
