import { ComponentRef, Injectable, Type } from '@angular/core';
import {
  Placement,
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from '@floating-ui/dom';
import { RwTooltipContainerComponent } from './tooltip-container/tooltip-container.component';
import { RwTooltipComponent } from './tooltip/tooltip.component';

export class Tooltip<T> {
  floatingCleanup: () => void;
  componentRef: ComponentRef<T>;

  constructor(componentRef: ComponentRef<T>) {
    this.componentRef = componentRef;
    // Both plain and custom hints start unpositioned in the shared overlay.
    componentRef.location.nativeElement.style.visibility = 'hidden';
  }
}

@Injectable({
  providedIn: 'root',
})
export class RwTooltipService {
  tooltips: Tooltip<unknown>[];
  container: RwTooltipContainerComponent;

  constructor() {
    this.tooltips = [];
  }
  registerContainer(container: RwTooltipContainerComponent): void {
    this.container = container;
  }
  add(
    text = '',
    width = 'auto',
    maxWidth = '',
    hideBack = false,
  ): Tooltip<RwTooltipComponent> {
    if (!this.container) {
      return null;
    }
    const componentRef =
      this.container.target.createComponent(RwTooltipComponent);

    const tooltip = new Tooltip(componentRef);

    this.tooltips.push(tooltip);

    componentRef.instance['text'] = text;
    componentRef.instance['hideBack'] = hideBack;
    if (width === 'auto') {
      componentRef.instance['whitespace'] = 'nowrap';
      componentRef.instance['width'] = 'auto';
    } else {
      componentRef.instance['whitespace'] = 'wrap';
      componentRef.instance['width'] = width;
    }
    if (maxWidth) {
      componentRef.instance['maxWidth'] = maxWidth;
      componentRef.instance['whitespace'] = 'wrap';
    }

    return tooltip;
  }
  place(
    tooltip: Tooltip<unknown>,
    element: HTMLElement,
    options?: { placements?: Placement },
  ) {
    if (!tooltip || tooltip.componentRef.hostView.destroyed) return;
    tooltip.floatingCleanup?.();
    const ref = tooltip.componentRef;
    const host: HTMLElement = ref.location.nativeElement;
    // Render projected content before measuring. Hidden elements still participate in layout.
    ref.changeDetectorRef.detectChanges();
    let revision = 0;
    const compute = async () => {
      const current = ++revision;
      const { x, y } = await computePosition(element, host, {
        placement: options?.placements,
        middleware: [offset({ mainAxis: 10 }), flip(), shift({ padding: 6 })],
      });
      if (current !== revision || ref.hostView.destroyed) return;
      if (!element.isConnected || !element.getClientRects().length) {
        host.style.visibility = 'hidden';
        return;
      }
      host.style.left = `${x}px`;
      host.style.top = `${y}px`;
      host.style.removeProperty('visibility');
    };

    const stop = autoUpdate(element, host, compute);
    tooltip.floatingCleanup = () => {
      ++revision;
      stop();
    };
  }
  addWithType<T>(
    contentType: Type<T>,
    data: { [P in keyof T]?: T[P] },
  ): Tooltip<T> {
    if (!this.container) return null;
    const componentRef = this.container.target.createComponent(contentType);

    const tooltip = new Tooltip(componentRef);
    this.tooltips.push(tooltip);

    for (const k in data) {
      componentRef.instance[k] = data[k];
    }

    return tooltip;
  }
  remove(tooltip: Tooltip<unknown>): void {
    const index = this.tooltips.indexOf(tooltip);
    if (index < 0) return;
    this.tooltips.splice(index, 1);
    tooltip.floatingCleanup?.();
    tooltip.componentRef.destroy();
  }
  removeAll(): void {
    for (const tooltip of [...this.tooltips]) this.remove(tooltip);
  }
}
