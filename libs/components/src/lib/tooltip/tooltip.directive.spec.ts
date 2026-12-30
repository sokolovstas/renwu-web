import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RwTooltipDirective } from './tooltip.directive';
import { RwTooltipService } from './tooltip.service';

@Component({
  imports: [RwTooltipDirective],
  template:
    '<button rwTooltip="Ready" tooltipPlacement="right" [tooltipOnFocus]="keyboard" [tooltipTimeout]="100">R</button>',
})
class Host {
  keyboard = false;
}

describe('RwTooltipDirective', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  function setup(keyboard = false) {
    const service = {
      add: jest.fn().mockReturnValue({}),
      place: jest.fn(),
      remove: jest.fn(),
    };
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [{ provide: RwTooltipService, useValue: service }],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.keyboard = keyboard;
    fixture.detectChanges();
    const button: HTMLButtonElement =
      fixture.nativeElement.querySelector('button');
    return { button, service, fixture };
  }

  it('opens on opted-in keyboard focus and dismisses on Escape or blur', () => {
    const { button, service } = setup(true);
    jest
      .spyOn(button, 'matches')
      .mockImplementation((s) => s === ':focus-visible');
    button.dispatchEvent(new FocusEvent('focusin'));
    jest.advanceTimersByTime(101);
    expect(service.add).toHaveBeenCalledTimes(1);
    expect(service.place).toHaveBeenCalledTimes(1);
    expect(service.place).toHaveBeenCalledWith(expect.anything(), button, {
      placements: 'right',
    });
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    button.dispatchEvent(new FocusEvent('focusout'));
    expect(service.remove).toHaveBeenCalledTimes(1);
    button.dispatchEvent(new FocusEvent('focusin'));
    button.dispatchEvent(new FocusEvent('focusout'));
    jest.advanceTimersByTime(101);
    expect(service.add).toHaveBeenCalledTimes(1);
  });

  it('keeps default tooltips hover-only and cleans them up once', () => {
    const { button, service, fixture } = setup();
    button.dispatchEvent(new FocusEvent('focusin'));
    jest.advanceTimersByTime(101);
    expect(service.add).not.toHaveBeenCalled();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    jest.advanceTimersByTime(101);
    expect(service.add).toHaveBeenCalledTimes(1);
    button.dispatchEvent(new MouseEvent('mousedown'));
    button.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.destroy();
    expect(service.remove).toHaveBeenCalledTimes(1);
  });
});
