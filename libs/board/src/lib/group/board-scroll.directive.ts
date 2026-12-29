import {
  DestroyRef,
  Directive,
  ElementRef,
  NgZone,
  OnChanges,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';

@Directive({
  selector: '[renwuBoardScroll]',
  standalone: true,
  host: { '[style.--toolbar-offset.px]': 'offset()' },
})
export class BoardScrollDirective implements OnChanges {
  readonly boardId = input<string>();
  readonly toolbar = input.required<HTMLElement>({ alias: 'renwuBoardScroll' });
  readonly offset = signal(0);
  private positions = new WeakMap<HTMLElement, number>();

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement;
    const destroy = inject(DestroyRef);
    const zone = inject(NgZone);
    afterNextRender(() => {
      if (!window.matchMedia) return;
      const mobile = window.matchMedia('(width < 852px)');
      const header = this.toolbar();
      const reset = () => this.reset();
      const scroll = (event: Event) => {
        const target = event.target;
        if (
          !mobile.matches ||
          !(target instanceof HTMLElement) ||
          !target.closest('.root-group') ||
          header.matches(':has(input:focus, textarea:focus, :focus-visible)')
        )
          return;
        this.track(target);
      };

      // Different layouts scroll the matrix, a column or the list itself.
      // Native scroll does not bubble, so listen once in the capture phase.
      zone.runOutsideAngular(() => {
        host.addEventListener('scroll', scroll, {
          capture: true,
          passive: true,
        });
        header.addEventListener('focusin', reset);
        mobile.addEventListener('change', reset);
        const observer =
          typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(reset);
        observer?.observe(header);
        destroy.onDestroy(() => {
          host.removeEventListener('scroll', scroll, true);
          header.removeEventListener('focusin', reset);
          mobile.removeEventListener('change', reset);
          observer?.disconnect();
        });
      });
    });
  }

  ngOnChanges(): void {
    this.reset();
  }

  private reset(): void {
    this.positions = new WeakMap();
    this.offset.set(0);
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
      if (top === 0 || anchor - top >= 12) this.offset.set(0);
      else if (top < anchor) return;
    } else {
      if (top > anchor && top - anchor < 24) return;
      if (top > anchor) {
        const height = this.toolbar().offsetHeight;
        // Keep the toolbar reachable on lists that would stop scrolling.
        if (max > height + 12) this.offset.set(-height);
      }
    }
    this.positions.set(target, top);
  }
}
