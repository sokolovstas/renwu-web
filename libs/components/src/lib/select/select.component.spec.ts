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
