import { TestBed } from '@angular/core/testing';
import { RwAlertService } from './alert.service';

describe('RwAlertService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('resolves a decision exactly once and clears the closing dialog', () => {
    const service = TestBed.inject(RwAlertService);
    const next = jest.fn(),
      complete = jest.fn();
    service.confirm('Test', '').subscribe({ next, complete });
    service.close();
    service.close({ label: 'Yes', affirmative: true });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ affirmative: false }),
    );
    expect(complete).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(250);
    expect(service.current).toBeNull();
  });
  it('keeps the next dialog and its subscription alive across the previous closing animation', () => {
    const service = TestBed.inject(RwAlertService);
    const second = jest.fn();
    service
      .confirm('First', '')
      .subscribe(() => service.confirm('Next', '').subscribe(second));
    service.close();
    jest.advanceTimersByTime(300);
    expect(service.current?.title).toBe('Next');
    service.close({ label: 'Proceed', affirmative: true });
    expect(second).toHaveBeenCalledWith({
      label: 'Proceed',
      affirmative: true,
    });
  });
  it('does not leave a request unresolved when replacing its dialog', () => {
    const service = TestBed.inject(RwAlertService);
    const first = jest.fn();
    service.prompt('First', '').subscribe(first);
    service.alert('Second', '');
    expect(first).toHaveBeenCalledWith(
      expect.objectContaining({ affirmative: false }),
    );
  });
});
