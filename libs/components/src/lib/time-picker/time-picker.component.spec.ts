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
    component.openEdit(false);
    component.onInputChange('1.2.3');
    expect(change.mock.calls.every(([value]) => value === 3601)).toBe(true);
  });

  it('keeps time logs in hours', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInputChange('2');
    expect(change).toHaveBeenCalledWith(7200);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
