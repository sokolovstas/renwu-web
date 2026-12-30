import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RwShortcutService } from '../shortcut/shortcut.service';
import { ShortcutServiceStub } from '../../test/shortcut-service-stub';
import { RwTimePickerComponent } from './time-picker.component';

jest.mock('duration-fns', () => ({
  __esModule: true,
  default: jest.requireActual('duration-fns'),
}));

describe('RwTimePickerComponent', () => {
  let component: RwTimePickerComponent;
  let fixture: ComponentFixture<RwTimePickerComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [FormsModule, RwTimePickerComponent],
      providers: [
        {
          provide: RwShortcutService,
          useClass: ShortcutServiceStub,
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwTimePickerComponent);
    component = fixture.componentInstance;
  });

  it.each([
    ['0,5', 14400],
    ['1.5d', 43200],
    ['1d 4h', 43200],
    ['2h', 7200],
    ['0,5 д.', 14400],
    ['1w', 144000],
    ['', 0],
  ])('parses %s in working day mode', (input, seconds) => {
    component.defaultInputUnit = 'days';
    component.writeValue(3600);
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInputChange(input);
    expect(change).toHaveBeenCalledWith(seconds);
  });

  it('preserves seconds on blur and invalid input', () => {
    component.defaultInputUnit = 'days';
    const change = jest.fn();
    component.registerOnChange(change);
    component.writeValue(3601);
    expect(component.getLabel()).toBe('0.125d');
    component.openEdit(true);
    component.openEdit(false);
    component.onInputChange('1.2.3');
    expect(component.value).toBe(3601);
    expect(change).not.toHaveBeenCalled();
  });

  it('keeps time logs in hours', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInputChange('2');
    expect(change).toHaveBeenCalledWith(7200);
  });

  it('never sends form changes on a value write, unchanged blur, Escape or a disabled control', () => {
    const change = jest.fn();
    const touched = jest.fn();
    component.registerOnChange(change);
    component.registerOnTouched(touched);
    component.writeValue(3601);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    input.focus();
    input.blur();
    expect(touched).toHaveBeenCalledTimes(1);
    input.focus();
    input.value = '14';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    component.setDisabledState(true);
    component.setFromHelper(7200);
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    expect(component.value).toBe(3601);
    expect(change).not.toHaveBeenCalled();
  });
  it('commits once on Enter and clips helper values to the allowed maximum', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.defaultInputUnit = 'days';
    component.writeValue(0);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    input.focus();
    input.value = '1,5';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    input.blur();
    expect(change.mock.calls).toEqual([[43200]]);
    component.max = 28800;
    component.setFromHelper(86400);
    expect(change.mock.calls).toEqual([[43200], [28800]]);
    expect(component.helpers.every((seconds) => seconds <= 28800)).toBe(true);
  });
  it('supports minutes and restores the last valid duration for malformed entries', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInputChange('2ч 10мин');
    component.onInputChange('12 broken');
    component.onInputChange('2h 10m');
    expect(change.mock.calls).toEqual([[7800]]);
  });
  it('offers a short preset when capped below one hour and hides an empty menu', () => {
    component.max = 1800;
    expect(component.helpers).toEqual([1800]);
    component.max = 0;
    fixture.detectChanges();
    component.openHelpers();
    expect(component.popupOpened).toBe(false);
    expect(fixture.nativeElement.querySelector('.time-trigger')).toBeNull();
  });
});
