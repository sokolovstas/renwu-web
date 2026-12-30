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
    expect(fixture.nativeElement.querySelector('.legend')).toBeNull();
  });
});
