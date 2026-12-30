import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IssueStatusComponent } from './status.component';

describe('IssueStatusComponent', () => {
  let fixture: ComponentFixture<IssueStatusComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IssueStatusComponent],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(IssueStatusComponent);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
  it('keeps labels legible across dark, light and uncolored statuses', () => {
    const badge = fixture.nativeElement.querySelector('.status') as HTMLElement;
    for (const [color, foreground] of [
      ['#121122', 'rgb(255, 255, 255)'],
      ['#fff', 'rgb(0, 0, 0)'],
      ['', ''],
    ]) {
      fixture.componentRef.setInput('value', { label: color || 'New', color });
      fixture.detectChanges();
      expect(badge.style.color).toBe(foreground);
      expect(badge.textContent.trim()).toBe(color || 'New');
    }
    fixture.componentRef.setInput('value', null);
    fixture.detectChanges();
    expect(badge.textContent.trim()).toBe('');
    expect(badge.hasAttribute('title')).toBe(false);
  });
});
