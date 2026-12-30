import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostBinding,
  HostListener,
  Input,
  OnChanges,
  Output,
  ViewChild,
  inject,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { parseRelativeDate } from '@renwu/utils';
import {
  endOfDay,
  format,
  isValid,
  parse,
  parseISO,
  startOfDay,
} from 'date-fns';
import { RwButtonComponent } from '../button/button.component';
import { RwCalendarComponent } from '../calendar/calendar.component';
import { RwDropDownComponent } from '../dropdown/dropdown.component';
import { RwIconComponent } from '../icon/icon.component';
import { RwDatePipe } from '../pipes/date.pipe';
import { RwTextInputComponent } from '../text-input/text-input.component';
import {
  RW_SHOW_DATE_FORMAT,
  RW_SHOW_DATE_TIME_FORMAT,
} from './date-picker.token';

export type DatePickerValue = Date | [Date, Date] | string | null;
type DateEdge = 'from' | 'to';

@Component({
  selector: 'rw-date-picker',
  standalone: true,
  imports: [
    RwDropDownComponent,
    RwCalendarComponent,
    RwTextInputComponent,
    RwButtonComponent,
    RwIconComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './date-picker.component.html',
  styleUrl: './date-picker.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RwDatePickerComponent),
      multi: true,
    },
  ],
  host: {
    role: 'button',
    'aria-haspopup': 'dialog',
    '[attr.aria-label]': "prompt + (label ? ' ' + label : '')",
    '[attr.aria-expanded]': 'opened',
    '[attr.aria-disabled]': '!!disabled',
    '[attr.tabindex]': 'disabled ? -1 : 0',
    '[class.focus]': 'opened',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwDatePickerComponent implements OnChanges, ControlValueAccessor {
  protected readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cd = inject(ChangeDetectorRef);
  private readonly dateTimeFormat =
    inject(RW_SHOW_DATE_TIME_FORMAT, { optional: true }) || 'P p';
  private readonly dateFormat =
    inject(RW_SHOW_DATE_FORMAT, { optional: true }) || 'P';
  @ViewChild('dropdown', { static: true }) dropdown: RwDropDownComponent;
  @ViewChild(RwCalendarComponent) calendar: RwCalendarComponent;
  @Input() @HostBinding('class.required') required: boolean;
  @Input() @HostBinding('class.disabled') disabled: boolean;
  @Input() range = false;
  @Input() helpers = true;
  @Input() displayFormat: string;
  @Input() prompt = inject(TranslocoService).translate('components.pick-date');
  @Input() showTime = false;
  @Input() allowNull = false;
  @Input() live = false;
  @Input() confirmRequired = false;
  @Input() maxDate: Date;
  @Input() minDate: Date;
  @Output() changed = new EventEmitter<DatePickerValue>();

  readonly quickDates = [
    ['last-3-hours', '-3h', 'now'],
    ['last-6-hours', '-6h', 'now'],
    ['last-12-hours', '-12h', 'now'],
    ['last-24-hours', '-24h', 'now'],
    ['last-2-days', '-2d', 'now'],
    ['last-7-days', '-7d', 'now'],
    ['last-30-days', '-30d', 'now'],
    ['today', 'now/d', 'now/d'],
    ['yesterday', '-1d/d', '-1d/d'],
    ['day-before-yesterday', '-2d/d', '-2d/d'],
    ['this-day-last-week', '-7d/d', '-7d/d'],
    ['previous-week', '-1w/w', '-1w/w'],
    ['this-week', 'now/w', 'now/w'],
    ['this-month', 'now/M', 'now/M'],
  ];
  readonly now = new Date();
  value: DatePickerValue = null;
  label = '';
  opened = false;
  selectionStart: Date | null = null;
  selectionEnd: Date | null = null;
  labelStart = '';
  labelEnd = '';
  invalid = false;
  private onTouched: () => void = () => undefined;
  private onChange: (value: DatePickerValue) => void = () => undefined;

  private get pattern(): string {
    return (
      this.displayFormat ||
      (this.showTime ? this.dateTimeFormat : this.dateFormat)
    );
  }
  private formatDate(date: Date | null): string {
    return date
      ? format(date, this.pattern, { locale: RwDatePipe.locale })
      : '';
  }
  private normalize(value: Date | string | null): Date | null {
    const date = typeof value === 'string' ? parseISO(value) : value;
    return date && isValid(date) && date.getFullYear() >= 1970 ? date : null;
  }
  private allowed(date: Date | null): boolean {
    return (
      !!date &&
      (!this.minDate || date >= startOfDay(this.minDate)) &&
      (!this.maxDate || date <= endOfDay(this.maxDate))
    );
  }
  private read(text: string, edge: DateEdge): Date | null {
    const raw = text.trim();
    if (!raw) return null;
    const date = parse(raw, this.pattern, new Date(), {
      locale: RwDatePipe.locale,
    });
    if (isValid(date)) return this.normalize(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return this.normalize(raw);
    return this.normalize(parseRelativeDate(raw, edge));
  }
  ngOnChanges(): void {
    this.writeValue(this.value);
  }
  writeValue(input: DatePickerValue): void {
    const start = this.normalize(Array.isArray(input) ? input[0] : input);
    const end = Array.isArray(input) ? this.normalize(input[1]) : start;
    this.value = start && end ? (this.range ? [start, end] : start) : null;
    this.selectionStart = start;
    this.selectionEnd = end;
    this.labelStart = this.formatDate(start);
    this.labelEnd = this.formatDate(end);
    this.label =
      this.range && this.value
        ? this.labelStart + ' – ' + this.labelEnd
        : this.labelStart;
    this.invalid = false;
    this.cd.markForCheck();
  }
  registerOnChange(fn: (value: DatePickerValue) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(value: boolean): void {
    this.disabled = value;
    if (value && this.opened) this.close();
    this.cd.markForCheck();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (
      event.target !== this.el.nativeElement ||
      event.defaultPrevented ||
      this.disabled
    )
      return;
    if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.openDateSelector(true);
    } else if (event.key === 'Escape' && this.opened) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }
  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    if (!this.dropdown.el.nativeElement.contains(event.target))
      this.openDateSelector();
  }
  openDateSelector(keyboard = false): void {
    if (this.disabled || this.opened) return;
    this.writeValue(this.value);
    this.opened = true;
    this.cd.detectChanges();
    this.dropdown.show();
    if (keyboard) this.calendar?.focusActive();
    else
      this.dropdown.el.nativeElement
        .querySelector('.dropdown-wrapper')
        ?.focus({ preventScroll: true });
  }
  onPopupKey(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      this.close();
    } else if (event.key === 'Enter') {
      event.stopPropagation();
      if (event.target instanceof HTMLInputElement) this.onApply();
    } else if (event.key === 'Tab') {
      const controls = Array.from(
        (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
          'input, rw-button[tabindex="0"]',
        ),
      );
      const first = controls.at(0),
        last = controls.at(-1);
      if (
        document.activeElement === event.currentTarget ||
        document.activeElement === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }
  setText(edge: DateEdge, value: string): void {
    if (edge === 'from') this.labelStart = value ?? '';
    else this.labelEnd = value ?? '';
    this.refreshDraft();
    if (this.live && !this.confirmRequired && !this.invalid) this.publish();
  }
  private refreshDraft(): void {
    const start = this.read(this.labelStart, 'from');
    const end = this.range ? this.read(this.labelEnd, 'to') : start;
    this.invalid = !this.allowed(start) || !this.allowed(end) || end < start;
    if (this.invalid) return;
    this.selectionStart = start;
    this.selectionEnd = end;
  }
  select(edge: DateEdge, date: Date): void {
    if (!this.allowed(date) || this.disabled) return;
    if (edge === 'from') {
      this.selectionStart = date;
      if (!this.range || !this.selectionEnd || this.selectionEnd < date)
        this.selectionEnd = this.range ? endOfDay(date) : date;
    } else {
      this.selectionEnd = date;
      if (!this.selectionStart || this.selectionStart > date)
        this.selectionStart = startOfDay(date);
    }
    this.labelStart = this.formatDate(this.selectionStart);
    this.labelEnd = this.formatDate(this.selectionEnd);
    this.invalid = false;
    if (!this.confirmRequired) {
      this.publish();
      if (!this.live && (!this.range || edge === 'to')) this.close();
    }
  }
  setRelative(from: string, to: string): void {
    this.labelStart = from;
    this.labelEnd = to;
    this.refreshDraft();
    if (!this.invalid && !this.confirmRequired) {
      this.publish();
      if (!this.live) this.close();
    }
  }
  onClearDate(): void {
    if (!this.allowNull || this.disabled) return;
    this.writeValue(null);
    this.changed.emit(null);
    this.onChange(null);
    this.close();
  }
  onApply(): void {
    if (this.disabled) return;
    this.refreshDraft();
    if (this.invalid) return;
    this.publish();
    this.close();
  }
  private publish(): void {
    if (!this.selectionStart || !this.selectionEnd) return;
    const value: DatePickerValue = this.range
      ? [this.selectionStart, this.selectionEnd]
      : this.selectionStart;
    this.writeValue(value);
    this.changed.emit(value);
    this.onChange(value);
  }
  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.writeValue(this.value);
    this.dropdown.hide();
    this.onTouched();
    if (!this.disabled) this.el.nativeElement.focus({ preventScroll: true });
  }
}
