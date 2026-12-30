import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  Output,
  inject,
} from '@angular/core';
import { IconSize, RwIconComponent } from '../icon/icon.component';
import { IconName } from '../icon/list';

export type RwButtonType =
  | 'quiet'
  | 'tab'
  | 'link'
  | 'type'
  | 'icon'
  | 'primary'
  | 'secondary';
@Component({
  selector: 'rw-button',
  host: {
    role: 'button',
    '[attr.aria-disabled]': '!!disabled || !!inProgress',
    '[attr.aria-busy]': 'inProgress ? true : null',
    '[attr.tabindex]': 'disabled || inProgress ? -1 : tabindex',
  },
  standalone: true,
  imports: [RwIconComponent],
  templateUrl: './button.component.html',
  styleUrl: './button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwButtonComponent {
  private cd = inject(ChangeDetectorRef);
  private element = inject<ElementRef<HTMLElement>>(ElementRef);

  clickCount = 0;

  @Input()
  tabindex = 0;

  @Output()
  clicked = new EventEmitter<void>();

  @Input()
  text: string;

  @Input()
  disabled: boolean;

  @Input()
  @HostBinding('class')
  typeButton: RwButtonType = 'primary';

  @Input()
  align: 'center' | 'start' = 'center';

  @Input()
  iconClass: IconName;

  @Input()
  iconSize: IconSize = 'large';

  @Input()
  selected: boolean;

  @Input()
  double: boolean;

  @Input()
  color: string;

  @Input()
  backgroundColor: string;

  @Input()
  borderColor: string;

  @Input()
  padding: string;

  @Input()
  borderRadius: string;

  @Input()
  timeout = 50;

  @Input()
  inProgress: boolean;

  @Input()
  isAttention: boolean;

  @HostListener('keydown', ['$event'])
  onKeyDownListener(event: KeyboardEvent): void {
    if (event.target !== this.element.nativeElement || event.defaultPrevented)
      return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      // Keep keyboard activation equivalent to a click, including routerLink.
      if (!event.repeat && !this.disabled && !this.inProgress) {
        this.element.nativeElement.click();
      }
    }
  }

  @HostListener('blur')
  @HostListener('mouseleave')
  onmouseleave(): void {
    this.clickCount = 0;
  }

  @HostListener('click', ['$event'])
  onHostClick(event: MouseEvent): void {
    // Inner controls handle their own clicks, including non-bubbling events.
    if (event.target === this.element.nativeElement) this.onClickButton(event);
  }

  onClickButton(event?: MouseEvent): void {
    if (this.disabled || this.inProgress) {
      event?.preventDefault();
      event?.stopPropagation();
      return;
    }
    this.onClick();
  }
  onClick(): void {
    if (this.double) {
      this.clickCount++;
      this.cd.markForCheck();
      if (this.clickCount === 2) {
        this.clickCount = 0;
        this.clicked.next();
      }
    } else {
      if (this.timeout === 0) {
        this.clicked.next();
      } else {
        globalThis.setTimeout(() => {
          if (!this.disabled && !this.inProgress) this.clicked.next();
        }, this.timeout);
      }
    }
  }
}
