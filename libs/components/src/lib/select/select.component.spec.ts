import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { ElementRef, NO_ERRORS_SCHEMA } from '@angular/core';
import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { RwSelectComponent } from './select.component';

describe('RwSelectComponent', () => {
  let component: RwSelectComponent;
  let fixture: ComponentFixture<RwSelectComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwSelectComponent],
      providers: [provideRouter([]), provideLocationMocks()],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwSelectComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens from the field padding without toggling twice on a child click', () => {
    const toggle = jest
      .spyOn(component, 'switchPopup')
      .mockImplementation(() => undefined);
    fixture.detectChanges();
    fixture.nativeElement.click();
    expect(toggle).toHaveBeenCalledTimes(1);
    fixture.nativeElement.querySelector('.rw-select-value').click();
    expect(toggle).toHaveBeenCalledTimes(2);
  });

  it('opens on native Space and does not scroll the page', () => {
    const open = jest
      .spyOn(component, 'switchPopup')
      .mockImplementation(() => undefined);
    const event = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    component.onKeyDown(event);
    expect(event.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledWith(true);
    component.setDisabledState(true);
    component.onKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('does not select a missing item with Enter after a search', () => {
    const select = jest.spyOn(component, 'onSelect');
    component.model.list.next([]);
    component.onSearchKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(select).not.toHaveBeenCalled();
  });

  it('focuses before the first keystroke and consumes Escape inside a nested panel', () => {
    fixture.detectChanges();
    const focus = jest.spyOn(component.input.nativeElement, 'focus');
    const close = jest
      .spyOn(component, 'switchPopup')
      .mockImplementation(() => undefined);
    component.opened = true;
    component.dropdownDisplayed();
    fixture.detectChanges();
    TestBed.tick();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    const stop = jest.spyOn(escape, 'stopPropagation');
    component.onSearchKeyDown(escape);
    expect(close).toHaveBeenCalledWith(false);
    expect(escape.defaultPrevented).toBe(true);
    expect(stop).toHaveBeenCalled();
  });

  it('preserves model selections on open and emits only deliberate changes', async () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.dropdown = {
      show: jest.fn(),
      hide: jest.fn(),
    } as unknown as typeof component.dropdown;
    jest.spyOn(component.model, 'show').mockImplementation(() => undefined);
    const current = { id: 'start', label: 'Start' };
    const next = { id: 'end', label: 'End' };
    component.model.list.next([current, next]);
    component.model.selected.next([current]);
    component.switchPopup(true);
    component.onSearchKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.model.selected.getValue()).toEqual([current]);
    expect(change).not.toHaveBeenCalled();
    component.switchPopup(true);
    component.onSelect(1);
    component.switchPopup(false);
    expect(change.mock.calls).toEqual([['end']]);
    component.switchPopup(true);
    component.onRemoveItem(new MouseEvent('click'), 0);
    component.switchPopup(false);
    await Promise.resolve();
    expect(change).toHaveBeenCalledTimes(2);
    expect(component.model.selected.getValue()).toEqual([]);
  });

  it('returns focus to search when picking multiple values', () => {
    component.model.many = true;
    component.model.list.next([{ id: 'm', label: 'Milestone' }]);
    component.opened = true;
    const input = document.createElement('input');
    component.input = new ElementRef(input);
    const focus = jest.spyOn(input, 'focus');
    component.onSelect(0);
    expect(focus).toHaveBeenCalled();
    expect(component.model.getData()).toEqual(['m']);
  });
});
