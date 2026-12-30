import { TestBed } from '@angular/core/testing';
import { RwRangeComponent } from './range.component';

describe('RwRangeComponent', () => {
  function setup(live = false, debounce = 0) {
    const fixture = TestBed.createComponent(RwRangeComponent);
    const slider = fixture.componentInstance;
    slider.min = 5;
    slider.max = 95;
    slider.step = 5;
    slider.live = live;
    slider.liveDebounce = debounce;
    const change = jest.fn();
    const touched = jest.fn();
    slider.registerOnChange(change);
    slider.registerOnTouched(touched);
    slider.writeValue(25);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    function set(value: number, event = 'input') {
      input.value = String(value);
      input.dispatchEvent(new Event(event));
    }
    return { slider, fixture, input, set, change, touched };
  }

  it('uses a native range and commits once on release by default', () => {
    const { set, change, input, touched } = setup();
    expect(input.type).toBe('range');
    expect(input.value).toBe('25');
    set(35);
    expect(change).not.toHaveBeenCalled();
    set(35, 'change');
    expect(change.mock.calls).toEqual([[35]]);
    input.dispatchEvent(new Event('blur'));
    expect(touched).toHaveBeenCalledTimes(1);
  });

  it('does not double-report the last live value or accept disabled input', () => {
    const { set, slider, change, fixture, input } = setup(true);
    set(35);
    set(35, 'change');
    slider.setDisabledState(true);
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    set(50);
    expect(change.mock.calls).toEqual([[35]]);
  });

  it('flushes the final value on release and cancels pending work on destroy', () => {
    jest.useFakeTimers();
    const { set, fixture, change } = setup(true, 50);
    set(35);
    set(45);
    jest.advanceTimersByTime(15);
    expect(change).not.toHaveBeenCalled();
    set(45, 'change');
    expect(change.mock.calls).toEqual([[45]]);
    set(80);
    fixture.destroy();
    jest.advanceTimersByTime(100);
    expect(change.mock.calls).toEqual([[45]]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });
});
