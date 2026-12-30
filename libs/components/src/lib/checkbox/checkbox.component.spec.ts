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

  it('respects disabled form controls and reports touch on blur', () => {
    const change = jest.fn();
    const touch = jest.fn();
    component.registerOnChange(change);
    component.registerOnTouched(touch);
    component.setDisabledState(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.tabIndex).toBe(-1);
    fixture.nativeElement.click();
    expect(change).not.toHaveBeenCalled();
    component.setDisabledState(false);
    fixture.detectChanges();
    fixture.nativeElement.click();
    fixture.nativeElement.dispatchEvent(new Event('blur'));
    expect(change).toHaveBeenCalledWith(true);
    expect(touch).toHaveBeenCalledTimes(1);
  });

  it('announces a mixed group and enables the whole group on click', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    fixture.componentRef.setInput('indeterminate', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.getAttribute('aria-checked')).toBe('mixed');
    fixture.nativeElement.click();
    expect(change).toHaveBeenCalledWith(true);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
