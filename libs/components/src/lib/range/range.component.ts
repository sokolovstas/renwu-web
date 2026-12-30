import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  forwardRef,
  HostBinding,
  Input,
  OnDestroy,
  Output,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'rw-range',
  standalone: true,
  templateUrl: './range.component.html',
  styleUrl: './range.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwRangeComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwRangeComponent implements OnDestroy, ControlValueAccessor {
  private readonly cd = inject(ChangeDetectorRef);
  private onChange: (value: number) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private pending?: ReturnType<typeof setTimeout>;
  private committed = 0;

  @Input() @HostBinding('class.required') required = false;
  @Input() disabled = false;
  @Input() min = 0;
  @Input() max = 100;
  @Input() step = 1;
  @Input() filled = false;
  @Input() live = false;
  @Input() liveDebounce = 0;
  @Input() ariaLabel?: string;

  @Output() readonly changed = new EventEmitter<number>();
  @Output() readonly enter = new EventEmitter<void>();
  @Output() readonly changeEnd = new EventEmitter<void>();

  value = 0;

  writeValue(value: number | null): void {
    this.cancelPending();
    this.value = this.committed = this.clamp(value);
    this.cd.markForCheck();
  }

  registerOnChange(fn: (value: number) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.writeValue(this.committed);
    this.cd.markForCheck();
  }

  protected get percent(): number {
    return this.max > this.min
      ? ((this.clamp(this.value) - this.min) * 100) / (this.max - this.min)
      : 0;
  }

  protected onInput(value: number): void {
    if (this.disabled) return;
    this.value = this.clamp(value);
    if (!this.live) return;
    this.cancelPending();
    if (this.liveDebounce > 0) {
      this.pending = setTimeout(() => this.commit(), this.liveDebounce);
    } else {
      this.commit();
    }
  }

  protected onChangeEnd(value: number): void {
    if (this.disabled) return;
    this.cancelPending();
    this.value = this.clamp(value);
    this.commit();
    this.changeEnd.emit();
  }

  ngOnDestroy(): void {
    this.cancelPending();
  }

  private clamp(value: number | null): number {
    const n = value ?? this.min;
    return Math.max(
      this.min,
      Math.min(this.max, Number.isFinite(n) ? n : this.min),
    );
  }

  private commit(): void {
    if (this.disabled || this.value === this.committed) return;
    this.committed = this.value;
    this.onChange(this.value);
    this.changed.emit(this.value);
  }

  private cancelPending(): void {
    clearTimeout(this.pending);
    this.pending = undefined;
  }
}
