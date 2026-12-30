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
    return { directive, pointer, start, move, stop };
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
});
