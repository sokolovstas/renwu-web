import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwUserService } from '../user/user.service';
import { IssuesStatusBarComponent } from './status-bar.component';

describe('IssuesStatusBarComponent', () => {
  let fixture: ComponentFixture<IssuesStatusBarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssuesStatusBarComponent],
      providers: [{ provide: RwUserService, useValue: {} }],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(IssuesStatusBarComponent);
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
  it('shows shares by count when estimates are absent, including zero progress', () => {
    fixture.componentRef.setInput('issues', [
      { status: { id: 'a', label: 'Open' } },
      { status: { id: 'b', label: 'Done', completed: true } },
    ]);
    fixture.detectChanges();
    const bar = fixture.componentInstance;
    expect(bar.progress).toMatchObject({
      estimatedTotal: 0,
      estimatedResolved: 0,
      percents: 50,
    });
    expect(bar.statusChilds.map((item) => item.progress)).toEqual([50, 50]);
    const selected = jest.fn();
    bar.itemClick.subscribe(selected);
    fixture.nativeElement.querySelector('rw-button').click();
    expect(selected).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    fixture.componentRef.setInput('issues', []);
    fixture.detectChanges();
    expect(bar.progress.percents).toBe(0);
    expect(fixture.nativeElement.querySelector('.progress-childs')).toBeNull();
  });

  it('keeps the filter action and the full accessible label on each inline segment', () => {
    fixture.componentRef.setInput('issues', [
      {
        status: { id: 'a', label: 'Open', color: '#123456' },
        estimated_time: 28800,
      },
      {
        status: { id: 'b', label: 'In review', color: '#bbbbbb' },
        estimated_time: 0,
      },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.legend')).toBeNull();
    const segments = fixture.nativeElement.querySelectorAll('.segment');
    expect(segments.length).toBe(2);
    expect(segments[0].querySelector('.label').textContent).toBe('Open');
    expect(segments[0].querySelector('.count').textContent).toBe('1');
    expect(
      segments[0].querySelector('rw-button').getAttribute('aria-label'),
    ).toBe('Open · 1 · 1d · 100%');
    const selected = jest.fn();
    fixture.componentInstance.itemClick.subscribe(selected);
    segments[1]
      .querySelector('rw-button')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(selected).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('uses child estimates before the parent percentage rounds off part of a day', () => {
    const day = 28800;
    fixture.componentRef.setInput('childs', {
      childs_total: 4,
      childs_resolved: 3,
      childs_estimated_total: 37 * day,
      childs_completed_total: (37 * day * 59) / 100,
      childs: [8, 6, 8, 15].map((days, i) => ({
        estimated_time: days * day,
        completion: i < 3 ? 100 : 0,
        status: { id: i < 3 ? 'a' : 'b', completed: i < 3 },
      })),
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.progress).toMatchObject({
      estimatedResolved: 22 * day,
      estimateRemaining: 15 * day,
      percents: expect.closeTo(59.46, 2),
    });
  });

  it('includes partial progress without counting a task as resolved', () => {
    fixture.componentRef.setInput('issues', [
      { estimated_time: 3600, status: { completed: true } },
      { estimated_time: 7200, completion: 25 },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.progress).toMatchObject({
      issueResolved: 1,
      estimatedResolved: 5400,
      estimateRemaining: 5400,
      percents: 50,
    });
  });

  it('retains the rollup when some child progress is unavailable', () => {
    fixture.componentRef.setInput('childs', {
      childs_total: 2,
      childs_resolved: 0,
      childs_estimated_total: 100,
      childs_completed_total: 42,
      childs: [{ estimated_time: 60, completion: 50 }, { estimated_time: 40 }],
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.progress.estimateRemaining).toBe(58);
  });

  it('preserves server totals and keeps the subtask view compact', () => {
    fixture.componentRef.setInput('childs', {
      childs_total: 10,
      childs_resolved: 2,
      childs_estimated_total: 8,
      childs_completed_total: 4,
      childs: [{ status: { id: 'a', label: 'Open' } }],
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.progress).toMatchObject({
      issueTotal: 10,
      percents: 50,
    });
    expect(fixture.nativeElement.querySelector('.compact')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('rw-button')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.caption').textContent,
    ).toContain('Open');
    expect(fixture.nativeElement.querySelector('.legend')).toBeNull();
  });
});
