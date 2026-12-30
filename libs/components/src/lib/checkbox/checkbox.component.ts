import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  forwardRef,
  HostBinding,
  HostListener,
  Input,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { parseBoolean } from '@renwu/utils';
import { RwIconComponent } from '../icon/icon.component';

const noop = (): void => {
  return;
};

@Component({
  selector: 'rw-checkbox',
  host: {
    role: 'checkbox',
    '[attr.aria-checked]': 'indeterminate ? "mixed" : !!value',
    '[attr.aria-disabled]': '!!disabled',
    '[attr.tabindex]': 'disabled ? -1 : tabindex',
  },
  standalone: true,
  imports: [RwIconComponent],
  templateUrl: './checkbox.component.html',
  styleUrl: './checkbox.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwCheckboxComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwCheckboxComponent implements ControlValueAccessor {
  private cd = inject(ChangeDetectorRef);

  @Input()
  @HostBinding('class.required')
  required: boolean;

  @HostBinding('class.borderless')
  borderless = true;

  @Input()
  tabindex = 0;

  value: boolean;

  @Input()
  @HostBinding('class.compact')
  compact = false;

  @Input()
  indeterminate = false;

  @Input()
  label: string;

  @Input()
  @HostBinding('class.disabled')
  disabled: boolean;

  private onTouchedCallback: () => void = noop;
  private onChangeCallback: (_: boolean) => void = noop;

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) this.onClickCheckbox(event);
    }
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    this.cd.markForCheck();
  }

  @HostListener('blur')
  onBlur(): void {
    this.onTouchedCallback();
  }

  writeValue(value: string | number | boolean): void {
    this.value = parseBoolean(value);
    this.cd.detectChanges();
  }

  registerOnChange(fn: (_: boolean) => void): void {
    this.onChangeCallback = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedCallback = fn;
  }

  @HostListener('click', ['$event'])
  onClickCheckbox(event: MouseEvent | KeyboardEvent): void {
    if (this.disabled) {
      return;
    }
    event.stopPropagation();
    this.value = this.indeterminate || !this.value;
    this.onChangeCallback(this.value);
  }
}
