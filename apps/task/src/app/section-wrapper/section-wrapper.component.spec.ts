import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TaskSectionConfig } from '../task-sections/task-section.model';
import { SectionWrapperComponent } from './section-wrapper.component';

describe('SectionWrapperComponent', () => {
  let component: SectionWrapperComponent;
  let fixture: ComponentFixture<SectionWrapperComponent>;

  const section: TaskSectionConfig = { element: 'div' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionWrapperComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionWrapperComponent);
    component = fixture.componentInstance;
    component.section = section;
    fixture.detectChanges();
  });

  it('keeps mounted content on refresh and restores a missing element', () => {
    const host = component.host.nativeElement;
    const original = host.firstElementChild;
    expect(original?.localName).toBe('div');
    fixture.detectChanges();
    expect(host.firstElementChild).toBe(original);
    original.remove();
    fixture.detectChanges();
    expect(host.childElementCount).toBe(1);
    expect(host.firstElementChild).not.toBe(original);
  });
});
