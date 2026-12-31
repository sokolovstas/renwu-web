import {
  DestroyRef,
  ElementRef,
  NgZone,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';

const HIDE_DISTANCE = 24;
const REVEAL_DISTANCE = 12;

/**
 * Shared mobile toolbar behaviour for nested native scrollers or a canvas
 * panned by transforms. Construct in the host component/directive's DI context.
 */
export class RwScrollToolbar {
  private readonly viewport = globalThis.matchMedia?.('(width < 852px)');
  readonly mobile = signal(this.viewport?.matches ?? false);
  readonly offset = signal(0);
  private positions = new WeakMap<HTMLElement, number>();
  private distance = 0;

  constructor(
    private readonly toolbar: () => HTMLElement,
    scrollRoot?: string,
  ) {
    const mobile = this.viewport;
    if (!mobile) return;
    const host = inject(ElementRef<HTMLElement>).nativeElement;
    const destroy = inject(DestroyRef);
    const zone = inject(NgZone);
    afterNextRender(() => {
      const header = this.toolbar();
      const reset = () => this.reset();
      const resize = () => {
        this.mobile.set(mobile.matches);
        this.reset();
      };
      const scroll = (event: Event) => {
        const target = event.target;
        if (
          scrollRoot &&
          target instanceof HTMLElement &&
          target.closest(scrollRoot) &&
          this.canHide()
        ) {
          this.track(target);
        }
      };

      zone.runOutsideAngular(() => {
        // Nested native scroll events don't bubble.
        if (scrollRoot) {
          host.addEventListener('scroll', scroll, {
            capture: true,
            passive: true,
          });
        }
        header.addEventListener('focusin', reset);
        mobile.addEventListener('change', resize);
        const observer =
          typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(reset);
        observer?.observe(header);
        destroy.onDestroy(() => {
          host.removeEventListener('scroll', scroll, true);
          header.removeEventListener('focusin', reset);
          mobile.removeEventListener('change', resize);
          observer?.disconnect();
        });
      });
    });
  }

  reset(): void {
    this.positions = new WeakMap();
    this.distance = 0;
    this.offset.set(0);
  }

  /** Only feed user gestures here, never zoom, recentring or resize. */
  pan(dx: number, dy: number): void {
    if (!this.canHide()) return;
    const delta = Math.abs(dx) > Math.abs(dy) ? Math.abs(dx) : dy;
    if (!delta) return;
    if (this.distance * delta < 0) this.distance = 0;
    this.distance += delta;
    if (this.distance <= -REVEAL_DISTANCE) {
      this.reset();
    } else if (!this.offset() && this.distance >= HIDE_DISTANCE) {
      this.offset.set(-this.toolbar().offsetHeight);
      this.distance = 0;
    }
  }

  private canHide(): boolean {
    return (
      this.mobile() &&
      !this.toolbar().matches(
        ':has(input:focus, textarea:focus, :focus-visible)',
      )
    );
  }

  private track(target: HTMLElement): void {
    const max = target.scrollHeight - target.clientHeight;
    const top = Math.max(0, Math.min(max, target.scrollTop));
    const anchor = this.positions.get(target) ?? 0;
    if (anchor === top) return;

    if (this.offset()) {
      // Expanding the scrollport can clamp scrollTop at the bottom. That
      // change is not an upward gesture.
      if (top === max && max > 0) {
        this.positions.set(target, top);
        return;
      }
      if (top === 0 || anchor - top >= REVEAL_DISTANCE) this.offset.set(0);
      else if (top < anchor) return;
    } else {
      if (top > anchor && top - anchor < HIDE_DISTANCE) return;
      if (top > anchor) {
        const height = this.toolbar().offsetHeight;
        // Keep the toolbar reachable on lists that would stop scrolling.
        if (max > height + REVEAL_DISTANCE) this.offset.set(-height);
      }
    }
    this.positions.set(target, top);
  }
}
