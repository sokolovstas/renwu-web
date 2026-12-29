import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { RwCheckboxComponent } from './checkbox.component';

describe('RwCheckboxComponent', () => {
  let component: RwCheckboxComponent;
  let fixture: ComponentFixture<RwCheckboxComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwCheckboxComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwCheckboxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps compact checkboxes accessible when toggled with Space', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    const event = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    fixture.nativeElement.dispatchEvent(event);
    fixture.detectChanges();
    expect(event.defaultPrevented).toBe(true);
    expect(fixture.nativeElement.getAttribute('aria-checked')).toBe('true');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
