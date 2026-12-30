import {
  Directive,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  Type,
  inject,
} from '@angular/core';
import { Placement } from '@floating-ui/dom';
import { RwTooltipService, Tooltip } from './tooltip.service';
import { RwTooltipComponent } from './tooltip/tooltip.component';

@Directive({
  selector: '[rwTooltip]',
  standalone: true,
})
export class RwTooltipDirective implements OnDestroy {
  private tooltipService = inject(RwTooltipService);
  private el = inject(ElementRef);

  showTimeout: ReturnType<typeof globalThis.setTimeout> | -1 = -1;
  floatingCleanup: () => void;

  @Input()
  set rwTooltip(value: string) {
    this._rwTooltip = value;
    if (this.tooltip && !this.tooltipType) {
      (this.tooltip.componentRef.instance as RwTooltipComponent)['text'] =
        value;
      setTimeout(() => {
        this.place();
      });
    }
  }

  get rwTooltip(): string {
    return this._rwTooltip;
  }
  _rwTooltip: string;

  @Input()
  set tooltipDisabled(value: boolean) {
    this._tooltipDisabled = value;
    if (value) this.hide();
  }
  get tooltipDisabled(): boolean {
    return this._tooltipDisabled;
  }
  _tooltipDisabled = false;

  @Input()
  tooltipPlacement: Placement = 'top';

  @Input()
  tooltipType: Type<unknown>;

  @Input()
  tooltipHideBack = false;

  @Input()
  tooltipData: unknown;

  @Input()
  tooltipTimeout = 500;

  /** Also show the hint on keyboard focus for compact or truncated controls. */
  @Input()
  tooltipOnFocus = false;

  @Input()
  tooltipWidth: string;

  @Input()
  tooltipMaxWidth: string;

  @Input()
  textAlign: string;

  tooltip?: Tooltip<RwTooltipComponent | unknown>;

  @Input()
  tooltipPadding = 7;

  @Input()
  tooltipDataField = 'data';

  @HostListener('mouseenter') onMouseEnter(): void {
    if (!this.tooltipType && (!this.rwTooltip || !this.rwTooltip.trim())) {
      return;
    }
    this.hide();
    this.showTimeout = globalThis.setTimeout(() => {
      if (this.tooltipDisabled) {
        return;
      }
      if (!this.tooltipType) {
        this.tooltip = this.tooltipService.add(
          this.rwTooltip,
          this.tooltipWidth,
          this.tooltipMaxWidth,
        );
      } else {
        this.tooltip = this.tooltipService.addWithType(
          this.tooltipType,
          this.tooltipData,
        );
      }
      if (!this.tooltip) {
        return;
      }
      this.showTimeout = globalThis.setTimeout(() => this.place());
    }, this.tooltipTimeout);
  }

  @HostListener('focusin', ['$event'])
  onFocus(event: FocusEvent): void {
    if (
      this.tooltipOnFocus &&
      (event.target as HTMLElement)?.matches(':focus-visible')
    ) {
      this.onMouseEnter();
    }
  }

  @HostListener('focusout')
  @HostListener('keydown.escape')
  onBlur(): void {
    if (this.tooltipOnFocus) this.hide();
  }

  @HostListener('mouseleave')
  @HostListener('mousedown')
  hide(): void {
    clearTimeout(this.showTimeout);
    if (this.tooltip) {
      this.tooltipService.remove(this.tooltip);
      this.tooltip = undefined;
    }
  }

  ngOnDestroy(): void {
    this.hide();
  }

  place(): void {
    if (!this.tooltip) {
      return;
    }
    this.tooltipService.place(this.tooltip, this.el.nativeElement);
  }
}
