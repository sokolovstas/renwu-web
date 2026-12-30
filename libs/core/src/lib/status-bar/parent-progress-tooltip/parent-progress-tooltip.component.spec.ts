import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ParentProgressTooltipComponent } from './parent-progress-tooltip.component';

describe('ParentProgressTooltipComponent', () => {
  let fixture: ComponentFixture<ParentProgressTooltipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParentProgressTooltipComponent],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ParentProgressTooltipComponent);
  });

  it('separates the hovered group from overall completion, using workdays', () => {
    fixture.componentRef.setInput('label', 'Review');
    fixture.componentRef.setInput('segment', {
      value: { color: '#123456' },
      count: 2,
      duration: 28800,
      progress: 25,
    });
    fixture.componentRef.setInput('data', {
      issueTotal: 10,
      issueResolved: 5,
      estimatedTotal: 115200,
      estimateRemaining: 57600,
      percents: 50,
    });
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent.trim();
    expect(content).toContain('Review');
    expect(content).toContain('25%');
    expect(content).toContain('2 / 10');
    expect(content).toContain('1d / 4d');
    expect(content).toContain('50%');
    expect(content).toContain('5 / 10');
    expect(content).toContain('2d');
  });
});
