import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

jest.mock('@floating-ui/dom', () => ({
  autoUpdate: jest.fn(() => jest.fn()),
  computePosition: async () => ({ x: 0, y: 0, placement: 'bottom' }),
  flip: jest.fn(),
  offset: jest.fn(),
  shift: jest.fn(),
}));

import { autoUpdate } from '@floating-ui/dom';
import { RwDropDownComponent } from './dropdown.component';

describe('RwDropDownComponent', () => {
  let component: RwDropDownComponent;
  let fixture: ComponentFixture<RwDropDownComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwDropDownComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwDropDownComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('releases the backdrop right away and can reopen during the fade', () => {
    jest.useFakeTimers();
    try {
      component.absolute = false;
      component.bindElement = document.createElement('div');
      component.show();
      fixture.detectChanges();
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);
      component.hide();
      fixture.detectChanges();
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
      component.show();
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);
      jest.advanceTimersByTime(200);
      fixture.detectChanges();
      expect(component.state).toBe('show');
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('closes once if a responsive layout removes the trigger from view', () => {
    jest.useFakeTimers();
    try {
      const anchor = document.createElement('div');
      const closed = jest.fn();
      const cleanup = jest.fn();
      let reposition: () => void;
      jest.mocked(autoUpdate).mockImplementationOnce((_ref, _menu, update) => {
        reposition = update;
        return cleanup;
      });
      jest.spyOn(anchor, 'offsetWidth', 'get').mockReturnValue(160);
      const rects = jest.spyOn(anchor, 'getClientRects');
      rects.mockReturnValue({ length: 1 } as DOMRectList);
      component.bindElement = anchor;
      component.closed.subscribe(closed);
      component.show();
      reposition();
      jest.advanceTimersByTime(60);
      expect(component.state).toBe('show');
      rects.mockReturnValue({ length: 0 } as DOMRectList);
      reposition();
      expect(component.state).toBe('void');
      expect(cleanup).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(180);
      expect(closed).toHaveBeenCalledTimes(1);
      expect(component.display).toBe('none');
    } finally {
      jest.useRealTimers();
    }
  });

  it('closes when an option is picked before the first positioning timer', () => {
    jest.useFakeTimers();
    try {
      component.absolute = false;
      component.bindElement = document.createElement('div');
      const closed = jest.fn();
      component.closed.subscribe(closed);
      component.show();
      component.hide();
      jest.advanceTimersByTime(250);
      expect(component.display).toBe('none');
      expect(component.state).toBe('void');
      expect(closed).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
