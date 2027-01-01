import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TimelineHolderDirective } from './timeline-holder.directive';

describe('timeline pan', () => {
  function setup() {
    const el = document.createElement('div');
    el.setPointerCapture = jest.fn();
    el.hasPointerCapture = jest.fn().mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        TimelineHolderDirective,
        { provide: ElementRef, useValue: new ElementRef(el) },
      ],
    });
    const directive = TestBed.inject(TimelineHolderDirective);
    const start = jest.fn(),
      move = jest.fn(),
      stop = jest.fn();
    const pinch = jest.fn();
    directive.pinch.subscribe(pinch);
    directive.dragStart.subscribe(start);
    directive.dragDelta.subscribe(move);
    directive.dragEnd.subscribe(stop);
    const pointer = {
      isPrimary: true,
      pointerId: 1,
      pointerType: 'touch',
      target: el,
      button: 0,
      clientX: 70,
      clientY: 100,
    } as unknown as PointerEvent;
    return { directive, pointer, start, move, stop, pinch, el };
  }

  it('distinguishes a tap from a drag and stops on cancellation', () => {
    const { directive, pointer, start, move, stop } = setup();
    directive.start(pointer);
    directive.move({ ...pointer, clientX: 68 });
    directive.end(pointer);
    expect(start).not.toHaveBeenCalled();
    directive.start(pointer);
    directive.move({ ...pointer, clientX: 55, clientY: 105 });
    directive.move({ ...pointer, pointerId: 2 });
    directive.move({ ...pointer, clientX: 51, clientY: 106 });
    directive.end({ ...pointer, type: 'pointercancel' });
    directive.move(pointer);
    expect(start).toHaveBeenCalledTimes(1);
    expect(move.mock.calls).toEqual([
      [{ deltaX: 15, deltaY: -5 }],
      [{ deltaX: 4, deltaY: -1 }],
    ]);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('leaves action buttons and mouse drags on bars alone', () => {
    const { directive, pointer, start } = setup();
    const bar = document.createElement('div');
    bar.className = 'bar';
    directive.start({ ...pointer, target: document.createElement('button') });
    directive.start({ ...pointer, pointerType: 'mouse', target: bar });
    directive.move({ ...pointer, clientX: 12 });
    expect(start).not.toHaveBeenCalled();
  });

  it('zooms around the moving midpoint, then pans with the remaining finger', () => {
    const { directive, pointer, move, start, stop, pinch, el } = setup();
    directive.pinchEnabled = true;
    const bar = document.createElement('div');
    bar.setPointerCapture = jest.fn();
    bar.className = 'bar';
    const second = { ...pointer, pointerId: 2, isPrimary: false, clientX: 160 };
    directive.start({ ...pointer, target: bar });
    directive.move({ ...pointer, clientX: 60 });
    expect(start).toHaveBeenCalledTimes(1);
    directive.start(second);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(el.setPointerCapture).toHaveBeenCalledWith(2);
    directive.move({ ...second, clientX: 180 });
    directive.move({ ...pointer, clientX: 30 });
    expect(move).toHaveBeenCalledTimes(1);
    directive.end({ ...pointer, type: 'pointerup' });
    expect(pinch.mock.calls).toEqual([
      [{ centerX: 110, factor: 1 }],
      [{ centerX: 120, factor: 1.2 }],
      [{ centerX: 105, factor: 1.5 }],
      [null],
    ]);
    directive.move({ ...second, clientX: 189 });
    expect(move).toHaveBeenLastCalledWith({ deltaX: -9, deltaY: 0 });
    directive.end(second);
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('ignores extra fingers, native desktop pinches, and stale events after cancellation', () => {
    const { directive, pointer, pinch } = setup();
    const second = { ...pointer, pointerId: 2, isPrimary: false, clientY: 200 };
    directive.start(pointer);
    directive.start(second);
    expect(pinch).not.toHaveBeenCalled();
    directive.end(pointer);
    directive.pinchEnabled = true;
    directive.start(pointer);
    directive.start(second);
    directive.start({ ...second, pointerId: 3 });
    directive.move({ ...second, pointerId: 3, clientX: 121 });
    directive.move({ ...second, clientY: 150 });
    directive.end({ ...second, type: 'pointercancel' });
    directive.end({ ...pointer, type: 'lostpointercapture' });
    directive.move(second);
    expect(pinch.mock.calls).toEqual([
      [{ centerX: 70, factor: 1 }],
      [{ centerX: 70, factor: 0.5 }],
      [null],
    ]);
  });

  it('allows touch gestures over milestone rows while preserving a normal tap', () => {
    const { directive, pointer, pinch, start, el } = setup();
    directive.pinchEnabled = true;
    const row = document.createElement('button');
    row.className = 'timeline-roadmap-item';
    row.setPointerCapture = jest.fn();
    const first = { ...pointer, target: row };
    directive.start(first);
    directive.end(first);
    expect(row.setPointerCapture).toHaveBeenCalledWith(1);
    expect(el.setPointerCapture).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();

    directive.start(first);
    const second = { ...first, pointerId: 2, isPrimary: false, clientX: 170 };
    directive.start(second);
    directive.move({ ...second, clientX: 220 });
    expect(pinch).toHaveBeenLastCalledWith({ centerX: 145, factor: 1.5 });
    expect(el.setPointerCapture).toHaveBeenCalledWith(2);
  });

  it('does not divide by zero or zoom on a control', () => {
    const { directive, pointer, pinch } = setup();
    directive.pinchEnabled = true;
    const second = { ...pointer, pointerId: 2, isPrimary: false };
    directive.start(pointer);
    directive.start({ ...second, target: document.createElement('button') });
    directive.move({ ...second, clientY: 124 });
    directive.start(second);
    expect(pinch).not.toHaveBeenCalled();
    directive.move({ ...second, clientY: 135 });
    expect(pinch).toHaveBeenCalledWith({ centerX: 70, factor: 1 });
  });
});
