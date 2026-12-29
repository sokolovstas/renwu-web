import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

jest.mock('@floating-ui/dom', () => ({
  autoUpdate: () => jest.fn(),
  computePosition: async () => ({ x: 0, y: 0, placement: 'bottom' }),
  flip: jest.fn(),
  offset: jest.fn(),
}));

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
