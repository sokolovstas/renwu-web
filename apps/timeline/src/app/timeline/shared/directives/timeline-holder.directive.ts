/* eslint-disable @angular-eslint/directive-selector */
import {
  Directive,
  ElementRef,
  EventEmitter,
  HostListener,
  Output,
  inject,
} from '@angular/core';

/** Canvas pan delta in scroll coordinates (positive = content moves left/up). */
export interface TimelinePanDelta {
  deltaX: number;
  deltaY: number;
}

@Directive({
  selector: '[renwu-timeline-holder]',
  standalone: true,
  // Keep browser pinch zoom available while dragging the chart with one finger.
  host: { '[style.touch-action]': '"pinch-zoom"' },
})
export class TimelineHolderDirective {
  @Output() readonly dragStart = new EventEmitter<void>();
  @Output() readonly dragDelta = new EventEmitter<TimelinePanDelta>();
  @Output() readonly dragEnd = new EventEmitter<void>();

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private pointer?: number;
  private dragging = false;
  private x = 0;
  private y = 0;

  @HostListener('pointerdown', ['$event'])
  start(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.pointer !== undefined)
      return;
    const target = event.target as Element;
    if (
      target.closest(
        'button, [role="button"], a, input, textarea, select, .bar-create-actions, .timeline-overlay-corner',
      )
    )
      return;
    if (event.pointerType !== 'touch' && target.closest('.bar')) return;
    this.pointer = event.pointerId;
    this.x = event.clientX;
    this.y = event.clientY;
    // Preserve clicks on the original row until movement actually starts.
    target.setPointerCapture(event.pointerId);
  }

  @HostListener('pointermove', ['$event'])
  move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    const deltaX = this.x - event.clientX;
    const deltaY = this.y - event.clientY;
    if (!this.dragging) {
      if (Math.hypot(deltaX, deltaY) < 5) return;
      this.dragging = true;
      this.host.setPointerCapture(event.pointerId);
      this.dragStart.emit();
    }
    this.x = event.clientX;
    this.y = event.clientY;
    this.dragDelta.emit({ deltaX, deltaY });
  }

  @HostListener('pointerup', ['$event'])
  @HostListener('pointercancel', ['$event'])
  @HostListener('lostpointercapture', ['$event'])
  end(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    // Switching capture from a child to the canvas bubbles a lost event.
    if (
      event.type === 'lostpointercapture' &&
      this.host.hasPointerCapture(event.pointerId)
    )
      return;
    this.pointer = undefined;
    if (this.dragging) {
      this.dragging = false;
      this.dragEnd.emit();
    }
  }
}
