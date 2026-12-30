import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostBinding,
  HostListener,
  inject,
  Input,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '../button/button.component';

const noop = () => {
  return;
};

@Component({
  selector: 'rw-text-input',
  standalone: true,
  imports: [RwButtonComponent, FormsModule, TranslocoPipe],
  templateUrl: './text-input.component.html',
  styleUrl: './text-input.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwTextInputComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwTextInputComponent implements OnDestroy, ControlValueAccessor {
  private el = inject(ElementRef);
  private cd = inject(ChangeDetectorRef);

  @HostBinding('class.focus')
  opened: boolean;

  @Input()
  @HostBinding('class.required')
  required: boolean;

  @Input()
  tabindex = 0;

  @Input()
  ariaLabel: string;

  @Input() placeholder?: string;
  /** An external listbox owns selection, Enter and Escape when configured. */
  @Input() listboxId?: string;
  @Input() activeOptionId?: string;
  @Input() listboxExpanded = false;

  private pending: ReturnType<typeof setTimeout> | undefined;
  private liveChanged = false;

  get hasValue(): boolean {
    return this.value != null && this.value !== '';
  }

  @Output()
  enter = new EventEmitter<{ target: RwTextInputComponent }>();

  @Output()
  focused = new EventEmitter<void>();

  @Output()
  blured = new EventEmitter<void>();

  @Output()
  clear = new EventEmitter<void>();

  @Input()
  opacity: number;

  @Input()
  live = false;

  @Input()
  liveDebounce = 0;

  @Input()
  prompt: string;

  /** Tighter layout when the floating label (`prompt`) is not used. */
  @HostBinding('class.rw-text-input-no-prompt')
  get noPrompt(): boolean {
    return !this.prompt;
  }

  @Input()
  type: 'string' | 'number' | 'float' = 'string';

  @Input()
  min = 0;

  @Input()
  max = Number.MAX_VALUE;

  @Input()
  maxlength: number;

  @Input()
  @HostBinding('class.disabled')
  disabled: boolean;

  @Input()
  showClear = false;

  @Input()
  @HostBinding('class.borderless')
  borderless = false;

  @Input()
  percentage: boolean;

  @Input()
  set password(value: boolean) {
    this.__password = value;
    if (value) {
      this.inputType = 'password';
    } else {
      this.inputType = 'text';
    }
  }
  get password(): boolean {
    return this.__password;
  }

  inputType = 'text';

  __password: boolean;

  @Input()
  eraseAfterChange = false;

  @Input()
  nopadding: boolean;

  @Input()
  keepFocus: boolean;

  @Input()
  filterFunction: (value: string | number) => string;

  @Input()
  multiline: boolean;

  @Input()
  uppercase: boolean;

  oldValue: string | number;

  set value(value: string | number) {
    if (this.uppercase && value && typeof value === 'string') {
      this._value = value.toUpperCase();
    } else {
      this._value = value;
    }
  }
  get value(): string | number {
    if (this.uppercase && this._value && typeof this._value === 'string') {
      return this._value.toUpperCase();
    } else {
      return this._value;
    }
  }

  _value: string | number;

  @ViewChild('container', { read: ElementRef })
  container: ElementRef;

  private onTouchedCallback: () => void = noop;

  private onChangeCallback: (_: string | number) => void = noop;

  @HostListener('keydown', ['$event'])
  onKeyDownListener(event: KeyboardEvent): void {
    if (
      this.listboxId ||
      event.isComposing ||
      event.target !== this.container?.nativeElement
    )
      return;
    if (event.key === 'Enter') {
      if (this.multiline && event.shiftKey) return;
      // Leave Ctrl/Cmd/Alt+Enter to form-level shortcuts (e.g. create task).
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      this.switchPopup(false, false, this.keepFocus);
      this.enter.next({ target: this });
      if (!this.keepFocus) this.container?.nativeElement.blur();
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.switchPopup(false, true);
      this.container?.nativeElement.blur();
      return;
    }
  }

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    event.stopPropagation();
    if (!this.disabled && event.target === this.el.nativeElement)
      this.setFocus();
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) {
      clearTimeout(this.pending);
      this.pending = undefined;
      this.opened = false;
    }
    this.cd.markForCheck();
  }

  writeValue(value: string | number): void {
    clearTimeout(this.pending);
    this.pending = undefined;
    this.value = value;
    this.parseValue();
    this.cd.markForCheck();
  }

  registerOnChange(fn: (_: string | number) => void): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }

  ngOnDestroy(): void {
    clearTimeout(this.pending);
    this.enter.complete();
    this.focused.complete();
    this.blured.complete();
    this.clear.complete();
    this.container = null;
  }

  switchPopup(
    value: boolean,
    omitChanges?: boolean,
    keepFocus?: boolean,
  ): void {
    if (this.disabled || value === this.opened) return;
    if (value) {
      this.opened = true;
      this.liveChanged = false;
      this.oldValue = this.value;
      this.setFocus();
    } else {
      this.opened = !!keepFocus;
      if (omitChanges) {
        clearTimeout(this.pending);
        this.value = this.oldValue;
        if (this.liveChanged) this.onChangeCallback(this.value);
      } else {
        this.parseValue();
        if (this.filterFunction) this.value = this.filterFunction(this.value);
        // Commit a pending search before the next field or submit action runs.
        if (!this.live || this.pending !== undefined) {
          clearTimeout(this.pending);
          this.onChangeCallback(this.value);
        }
        if (this.eraseAfterChange) this.value = null;
      }
      this.pending = undefined;
      if (keepFocus) this.oldValue = this.value;
    }
    this.cd.markForCheck();
  }

  onInput(value: string): void {
    this.value = value;
    this.parseValue();
    if (!this.live) return;
    if (this.filterFunction) this.value = this.filterFunction(this.value);
    clearTimeout(this.pending);
    const emit = () => {
      this.pending = undefined;
      this.liveChanged = true;
      this.onChangeCallback(this.value);
    };
    if (this.liveDebounce > 0) {
      this.pending = setTimeout(emit, this.liveDebounce);
    } else {
      emit();
    }
  }

  onFocusIn(): void {
    this.switchPopup(true);
    this.focused.next();
  }

  getDisplayValue(): string {
    if (this.password && this.value && typeof this.value === 'string') {
      return this.value.replace(/./g, '•');
    } else {
      return (this.value ?? '').toString();
    }
  }
  onClear(): void {
    if (this.disabled) return;
    clearTimeout(this.pending);
    this.pending = undefined;
    this.value = '';
    this.oldValue = '';
    this.onChangeCallback(this.value);
    this.clear.next();
    this.setFocus();
  }
  setFocus(): void {
    const input = this.container?.nativeElement as HTMLElement | undefined;
    if (!this.disabled && input && input !== document.activeElement)
      input.focus();
  }
  parseValue(): void {
    if (this.type !== 'number' && this.type !== 'float') {
      return;
    }
    this.value = this.value || '';
    this.checkAtMinMax();
    this.checkIsNaN();
    this.cd.markForCheck();
  }
  checkAtMinMax(): void {
    if (
      this.value &&
      this.type === 'float' &&
      typeof this.value === 'string' &&
      (this.value[this.value.length - 1] === '.' ||
        this.value[this.value.length - 1] === ',')
    ) {
      return;
    }
    if (this.type === 'number') {
      this.value = parseInt(this.value.toString(), 10);
    } else {
      this.value = parseFloat(this.value.toString());
    }
    if (this.value > this.max) {
      this.value = this.max;
    }
    if (this.value < this.min) {
      this.value = this.min;
    }
  }
  checkIsNaN(): void {
    if (this.type === 'number') {
      if (isNaN(Number(this.value))) {
        this.value = 0;
      }
    } else if (this.type === 'float') {
      if (isNaN(Number(this.value))) {
        this.value = null;
      }
    }
  }
  onBlur(): void {
    this.switchPopup(false);
    this.onTouchedCallback();
    this.blured.next();
  }
}
