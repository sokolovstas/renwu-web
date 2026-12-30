import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RwTextInputComponent } from './text-input.component';

describe('RwTextInputComponent', () => {
  let component: RwTextInputComponent;
  let fixture: ComponentFixture<RwTextInputComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [FormsModule, RwTextInputComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwTextInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reports text input without a keyboard event in live mode', async () => {
    fixture.componentRef.setInput('live', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const change = jest.fn();
    component.registerOnChange(change);
    const control = fixture.nativeElement.querySelector('input');
    control.value = 'VO-7';
    control.dispatchEvent(new Event('input'));
    expect(change).toHaveBeenCalledWith('VO-7');
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('delegates result navigation to the attached listbox without blurring', () => {
    fixture.componentRef.setInput('listboxId', 'results');
    fixture.componentRef.setInput('activeOptionId', 'result-2');
    fixture.componentRef.setInput('listboxExpanded', true);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe('results');
    expect(input.getAttribute('aria-activedescendant')).toBe('result-2');
    input.focus();
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(document.activeElement).toBe(input);
  });

  it('keeps non-live input local until commit', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInput('Draft');
    expect(change).not.toHaveBeenCalled();
    expect(component.value).toBe('Draft');
  });

  it('labels and commits the native input on keyboard blur', async () => {
    fixture.componentRef.setInput('prompt', 'Title');
    fixture.detectChanges();
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Title');
    expect(input.tabIndex).toBe(0);
    expect(fixture.nativeElement.tabIndex).toBe(-1);
    const change = jest.fn();
    const touched = jest.fn();
    component.registerOnChange(change);
    component.registerOnTouched(touched);
    input.focus();
    input.value = 'Updated title';
    input.dispatchEvent(new Event('input'));
    input.blur();
    expect(change).toHaveBeenCalledWith('Updated title');
    expect(touched).toHaveBeenCalledTimes(1);
  });

  it('does not restore pending search text after clearing or cancelling', () => {
    jest.useFakeTimers();
    try {
      const change = jest.fn();
      component.registerOnChange(change);
      component.live = true;
      component.liveDebounce = 200;
      component.switchPopup(true);
      component.onInput('first');
      component.onClear();
      component.onInput('second');
      component.switchPopup(false, true);
      jest.advanceTimersByTime(300);
      expect(change.mock.calls).toEqual([['']]);
      expect(component.value).toBe('');
    } finally {
      jest.useRealTimers();
    }
  });

  it('commits a pending live edit only once on blur', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.live = true;
    component.liveDebounce = 250;
    component.switchPopup(true);
    component.onInput('query');
    component.onBlur();
    expect(change.mock.calls).toEqual([['query']]);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // it(`should set value 'works'`, async(() => {
  //   component.writeValue('works');
  //   fixture.detectChanges();
  //   const compiled = fixture.debugElement.nativeElement;
  //   expect(compiled.querySelector('.rw-text-input-container').getAttribute('value')).toContain('works');
  // }));
});
