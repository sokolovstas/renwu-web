/* eslint-disable @angular-eslint/directive-selector */
import {
  Directive,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  inject,
} from '@angular/core';

/** Canvas pan delta in scroll coordinates (positive = content moves left/up). */
export interface TimelinePanDelta {
  deltaX: number;
  deltaY: number;
}

/** Absolute ratio from the start of a two-finger gesture, in client coordinates. */
export interface TimelinePinch {
  centerX: number;
  factor: number;
}

type Contact = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>;

@Directive({
  selector: '[renwu-timeline-holder]',
  standalone: true,
  // Only the chart owns touch gestures. Leave the task list and the page native.
  host: { '[style.touch-action]': 'pinchEnabled ? "none" : "pinch-zoom"' },
})
export class TimelineHolderDirective {
  @Input() pinchEnabled = false;
  @Output() readonly dragStart = new EventEmitter<void>();
  @Output() readonly dragDelta = new EventEmitter<TimelinePanDelta>();
  @Output() readonly dragEnd = new EventEmitter<void>();
  @Output() readonly pinch = new EventEmitter<TimelinePinch | null>();

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly contacts = new Map<number, Contact>();
  private dragging = false;
  private startDistance = 0;

  @HostListener('pointerdown', ['$event'])
  start(event: PointerEvent): void {
    const { pointerId, pointerType, button } = event;
    if (button !== 0 || this.contacts.has(pointerId) || this.contacts.size >= 2)
      return;
    const target = event.target as Element;
    const control = target.closest(
      'button, [role="button"], a, input, textarea, select, .bar-create-actions, .timeline-overlay-corner',
    );
    // Each milestone is a full-width button. A tap still selects it, but
    // starting a pan or pinch on its row must also work on short screens.
    const milestoneTouch =
      this.pinchEnabled &&
      pointerType === 'touch' &&
      control?.matches('.timeline-roadmap-item');
    if (control && !milestoneTouch) return;
    if (pointerType !== 'touch' && target.closest('.bar')) return;

    const [first] = this.contacts.values();
    if (!first) {
      if (!event.isPrimary) return;
      // Preserve clicks on the original row until movement actually starts.
      target.setPointerCapture(pointerId);
      this.contacts.set(pointerId, event);
      return;
    }
    if (
      !this.pinchEnabled ||
      first.pointerType !== 'touch' ||
      pointerType !== 'touch'
    )
      return;

    this.finishDrag();
    this.contacts.set(pointerId, event);
    // A pinch starting on a bar must not open that task on release.
    for (const id of this.contacts.keys()) this.host.setPointerCapture(id);
    this.emitPinch();
  }

  @HostListener('pointermove', ['$event'])
  move(event: PointerEvent): void {
    const previous = this.contacts.get(event.pointerId);
    if (!previous) return;
    if (this.contacts.size === 2) {
      this.contacts.set(event.pointerId, event);
      this.emitPinch();
      return;
    }

    const deltaX = previous.clientX - event.clientX;
    const deltaY = previous.clientY - event.clientY;
    if (!this.dragging) {
      if (Math.hypot(deltaX, deltaY) < 5) return;
      this.dragging = true;
      this.host.setPointerCapture(event.pointerId);
      this.dragStart.emit();
    }
    this.contacts.set(event.pointerId, event);
    this.dragDelta.emit({ deltaX, deltaY });
  }

  private emitPinch(): void {
    const [a, b] = this.contacts.values();
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    // A coincident pair has no usable scale yet.
    if (distance < 5) return;
    this.startDistance ||= distance;
    this.pinch.emit({
      centerX: (a.clientX + b.clientX) / 2,
      factor: distance / this.startDistance,
    });
  }

  @HostListener('pointerup', ['$event'])
  @HostListener('pointercancel', ['$event'])
  @HostListener('lostpointercapture', ['$event'])
  end(event: PointerEvent): void {
    // Switching capture from a child to the canvas bubbles a lost event.
    if (
      event.type === 'lostpointercapture' &&
      this.host.hasPointerCapture(event.pointerId)
    )
      return;
    if (!this.contacts.delete(event.pointerId)) return;
    if (this.startDistance) {
      this.startDistance = 0;
      this.pinch.emit(null);
    }
    // Keep the remaining finger's latest coordinates as a fresh pan origin.
    this.finishDrag();
  }

  private finishDrag(): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.dragEnd.emit();
  }
}
