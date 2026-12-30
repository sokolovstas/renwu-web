import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Injector,
  Output,
  ViewChild,
  forwardRef,
  HostBinding,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Duration, formatDuration } from 'date-fns';
import { RwButtonComponent } from '../button/button.component';
import { RwDropDownComponent } from '../dropdown/dropdown.component';
import { IconName } from '../icon/list';
import { RwDatePipe } from '../pipes/date.pipe';
import {
  RwDurationToStringPipe,
  WORKDAY_HOURS,
} from '../pipes/duration-to-string.pipe';
import { RW_TIME_PICKER_HELPER_ICON } from './time-picker.tokens';

@Component({
  selector: 'rw-time-picker',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwDropDownComponent,
    RwDurationToStringPipe,
    TranslocoPipe,
  ],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwTimePickerComponent),
      multi: true,
    },
  ],
  templateUrl: './time-picker.component.html',
  styleUrl: './time-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.disabled]': 'disabled',
    '[class.focus]': 'editOpened || popupOpened',
    '[class.no-prompt]': '!prompt',
    '[class.required]': 'required',
  },
})
export class RwTimePickerComponent implements ControlValueAccessor {
  private readonly cd = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  @ViewChild('dropdown') dropdown: RwDropDownComponent;
  @ViewChild('input') input: ElementRef<HTMLInputElement>;
  @ViewChild('trigger', { read: ElementRef }) trigger: ElementRef<HTMLElement>;
  @Input() required = false;
  @Input() tabindex = 0;
  @Input() @HostBinding('style.opacity') opacity?: number;
  @Input() @HostBinding('class.no-padding') nopadding = false;
  @Input() prompt = 'Set time';
  @Input() placeholder = '';
  @Input() max: number;
  @Input() disabled = false;
  @Input() icon: IconName =
    inject<IconName>(RW_TIME_PICKER_HELPER_ICON, { optional: true }) ??
    'timelapse';
  @Input() normalize = false;
  @Input() hoursInDay = WORKDAY_HOURS;
  @Input() daysInWeek = 5;
  @Input() defaultInputUnit: keyof Duration = 'hours';
  @Input() showClear = false;
  @Output() enter = new EventEmitter<void>();
  value = 0;
  valueInput = '';
  editOpened = false;
  popupOpened = false;
  private onTouched: () => void = () => undefined;
  private onChange: (value: number) => void = () => undefined;

  get helpers(): number[] {
    const hour =
      this.defaultInputUnit === 'days' ? (this.hoursInDay * 3600) / 8 : 3600;
    if (this.max != null && this.max < hour)
      return this.max > 0 ? [this.max] : [];
    return [1, 2, 3, 4, 6, 8, 10, 12, 16, 24, 32, 40]
      .map((v) => Math.round(v * hour))
      .filter((v) => this.max == null || v <= this.max);
  }
  registerOnChange(fn: (value: number) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean) {
    this.disabled = disabled;
    if (disabled) {
      this.editOpened = false;
      this.closeHelpers(false);
    }
    this.cd.markForCheck();
  }
  writeValue(value: number) {
    this.value = Number.isFinite(value) ? value : 0;
    this.valueInput = this.editLabel();
    this.cd.markForCheck();
  }
  private duration() {
    return {
      hours: Math.floor(this.value / 3600),
      minutes: Math.floor(this.value / 60) % 60,
      seconds: this.value % 60,
    };
  }
  private editLabel(): string {
    if (!this.value) return '';
    if (this.defaultInputUnit === 'days') {
      return Number((this.value / (this.hoursInDay * 3600)).toFixed(6)) + 'd';
    }
    const { hours, minutes, seconds } = this.duration();
    return [
      hours && hours + 'h',
      minutes && minutes + 'm',
      seconds && seconds + 's',
    ]
      .filter(Boolean)
      .join(' ');
  }
  getLabel(): string {
    if (!this.value) return '';
    if (this.defaultInputUnit === 'days')
      return RwDurationToStringPipe.t(this.value, 'workdays', this.hoursInDay);
    const d: Duration = this.duration();
    if (this.normalize && d.hours >= 24) {
      d.days = Math.floor(d.hours / 24);
      d.hours %= 24;
    }
    return formatDuration(d, { locale: RwDatePipe.locale });
  }
  private parse(input: string): number | null {
    const day = this.hoursInDay * 3600;
    const units: Record<string, number> = {
      w: day * this.daysInWeek,
      d: day,
      h: 3600,
      m: 60,
      s: 1,
    };
    const implicit: Partial<Record<keyof Duration, number>> = {
      weeks: units['w'],
      days: day,
      hours: 3600,
      minutes: 60,
      seconds: 1,
    };
    let rest = input
      .trim()
      .toLowerCase()
      .replace(/,/g, '.')
      .replace(/д\.?|天/g, 'd')
      .replace(/ч\.?/g, 'h')
      .replace(/мин\.?/g, 'm')
      .replace(/с\.?/g, 's');
    let seconds = 0;
    while (rest) {
      const part = rest.match(/^(\d+(?:\.\d+)?|\.\d+)\s*([wdhms]|$)\s*/);
      if (!part) return null;
      seconds +=
        Number(part[1]) *
        (units[part[2]] ?? implicit[this.defaultInputUnit] ?? 3600);
      rest = rest.slice(part[0].length);
    }
    return Number.isSafeInteger(Math.round(seconds))
      ? Math.round(seconds)
      : null;
  }
  private commit(seconds: number) {
    if (this.disabled) return;
    const next = Math.max(0, Math.min(seconds, this.max ?? Infinity));
    if (next !== this.value) {
      this.value = next;
      this.onChange(next);
    }
    this.valueInput = this.editLabel();
    this.cd.markForCheck();
  }
  openEdit(edit: boolean, cancel = false): void {
    if (this.disabled || edit === this.editOpened) return;
    this.editOpened = edit;
    if (edit) {
      this.valueInput = this.editLabel();
    } else {
      if (!cancel && this.valueInput !== this.editLabel())
        this.onInputChange(this.valueInput);
      this.onTouched();
    }
    this.cd.markForCheck();
  }
  onInputChange(value: string) {
    const seconds = this.parse(value);
    if (seconds !== null) this.commit(seconds);
  }
  onKeyDown(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.openEdit(false, event.key === 'Escape');
      this.input.nativeElement.blur();
      if (event.key === 'Enter') this.enter.emit();
    } else if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      this.openHelpers();
    }
  }
  @HostListener('click', ['$event'])
  onClick(event: MouseEvent) {
    if (event.target === this.host.nativeElement) this.setFocus();
  }
  setFocus() {
    if (!this.disabled) this.input?.nativeElement.focus();
  }
  openHelpers() {
    if (this.disabled || this.popupOpened || !this.helpers.length) return;
    this.popupOpened = true;
    this.dropdown.show();
    afterNextRender(
      () => {
        if (!this.popupOpened) return;
        const menu: HTMLElement = this.dropdown.el.nativeElement;
        menu
          .querySelector<HTMLElement>('rw-button')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  closeHelpers(restore = true) {
    if (!this.popupOpened) return;
    this.popupOpened = false;
    this.dropdown?.hide();
    if (restore && !this.disabled)
      this.trigger?.nativeElement.focus({ preventScroll: true });
    this.cd.markForCheck();
  }
  handleHelperKey(event: KeyboardEvent) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      this.closeHelpers();
      return;
    }
    const choices = Array.from(
      (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
        'rw-button',
      ),
    );
    const i = choices.indexOf(event.target as HTMLElement);
    const steps: Record<string, number> = {
      ArrowUp: -3,
      ArrowDown: 3,
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -i,
      End: choices.length - i - 1,
    };
    if (i >= 0 && Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      choices[
        Math.min(Math.max(0, i + steps[event.key]), choices.length - 1)
      ]?.focus();
    }
  }
  setFromHelper(value: number) {
    if (this.disabled) return;
    this.commit(value);
    this.onTouched();
    this.closeHelpers();
  }
  onClear() {
    if (!this.disabled) {
      this.commit(0);
      this.onTouched();
      this.setFocus();
    }
  }
}
