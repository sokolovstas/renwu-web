import { TestBed } from '@angular/core/testing';
import { RwDatePickerComponent } from './date-picker.component';

describe('RwDatePickerComponent', () => {
  let component: RwDatePickerComponent;
  let changed: jest.Mock;
  beforeEach(() => {
    const fixture = TestBed.createComponent(RwDatePickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.displayFormat = 'dd.MM.yyyy';
    changed = jest.fn();
    component.registerOnChange(changed);
  });
  it('emits a single selection exactly once even when the dropdown also reports closing', () => {
    const date = new Date(2027, 0, 10);
    component.openDateSelector();
    component.select('from', date);
    component.close();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(date);
    expect(component.label).toBe('10.01.2027');
  });
  it('does not turn an invalid date or an out-of-range day into today', () => {
    component.writeValue('2027-01-05');
    component.maxDate = new Date(2027, 0, 6);
    component.openDateSelector();
    for (const text of ['31.02.2027', 'tomorrow', '2027-01-09']) {
      component.setText('from', text);
      component.onApply();
      expect(component.invalid).toBe(true);
    }
    component.close();
    expect(changed).not.toHaveBeenCalled();
    expect(component.label).toBe('05.01.2027');
  });
  it('keeps focus in the picker after invalid input and lets Escape cancel the draft', async () => {
    const fixture = TestBed.createComponent(RwDatePickerComponent);
    fixture.detectChanges();
    const picker = fixture.componentInstance;
    picker.writeValue('2027-01-05');
    picker.openDateSelector();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    input.focus();
    input.value = 'not a date';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(picker.invalid).toBe(true);
    expect(document.activeElement).toBe(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(picker.opened).toBe(false);
    expect(picker.value).toEqual(new Date(2027, 0, 5));
  });
  it('keeps a range pending until apply and returns both dates', () => {
    component.range = true;
    component.confirmRequired = true;
    const first = new Date(2027, 0, 4);
    const last = new Date(2027, 0, 6);
    component.writeValue([first, last]);
    component.openDateSelector();
    component.select('to', new Date(2027, 0, 7));
    component.close();
    expect(changed).not.toHaveBeenCalled();
    expect(component.value).toEqual([first, last]);
    component.setText('to', '08.01.2027');
    component.onApply();
    expect(changed).toHaveBeenCalledWith([first, new Date(2027, 0, 8)]);
  });
  it('honours disabled controls and explicit clearing', () => {
    component.allowNull = true;
    component.writeValue('2027-01-05');
    component.setDisabledState(true);
    component.openDateSelector();
    component.onClearDate();
    expect(component.opened).toBe(false);
    expect(changed).not.toHaveBeenCalled();
    component.setDisabledState(false);
    component.onClearDate();
    expect(changed).toHaveBeenCalledWith(null);
    expect(component.label).toBe('');
  });
});
