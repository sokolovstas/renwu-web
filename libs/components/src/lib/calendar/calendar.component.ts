import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  inject,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  addDays,
  addMonths,
  addYears,
  eachDayOfInterval,
  endOfISOWeek,
  endOfMonth,
  getISODay,
  isSameDay,
  isValid,
  setMonth,
  setYear,
  startOfDay,
  startOfISOWeek,
  startOfMonth,
} from 'date-fns';
import { RwButtonComponent } from '../button/button.component';

export interface RwCalendarDay {
  date: Date;
  label: string;
  today: boolean;
  first: boolean;
  last: boolean;
  isoweekday: number;
  selected: boolean;
  selectedStart: boolean;
  selectedEnd: boolean;
  overflow: boolean;
  holiday: boolean;
  period: boolean;
}
type RwCalendarViewState = 'month' | 'months' | 'years';

@Component({
  selector: 'rw-calendar',
  standalone: true,
  imports: [RwButtonComponent, TranslocoPipe],
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwCalendarComponent implements OnInit, OnChanges {
  private readonly cd = inject(ChangeDetectorRef);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locale = inject(TranslocoService).getActiveLang() || 'en';
  private readonly monthName = new Intl.DateTimeFormat(this.locale, {
    month: 'long',
  });
  private readonly weekday = new Intl.DateTimeFormat(this.locale, {
    weekday: 'short',
  });
  readonly fullDate = new Intl.DateTimeFormat(this.locale, {
    dateStyle: 'long',
  });

  @Input() hideOverflow: boolean;
  @Input() selectionStart: Date;
  @Input() selectionEnd: Date;
  @Input() holidays: Date[];
  @Input() hideMonthYearSelection: boolean;
  @Input() currentDate: Date = new Date();
  @Input() minDate: Date;
  @Input() maxDate: Date;
  @Output() changed = new EventEmitter<Date>();

  dateCells: RwCalendarDay[] = [];
  currentState: RwCalendarViewState = 'month';
  currentMonth: number;
  currentYear: number;
  years: number[] = [];
  currentEra: string;
  activeDate: RwCalendarDay;
  readonly weekdays = Array.from({ length: 7 }, (_, i) =>
    this.weekday.format(new Date(2024, 0, 1 + i)),
  );
  readonly months = Array.from({ length: 12 }, (_, i) =>
    this.monthName.format(new Date(2024, i, 1)),
  );

  ngOnInit(): void {
    if (!this.dateCells.length) this.render();
  }
  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['currentDate'] ||
      changes['holidays'] ||
      changes['hideOverflow']
    ) {
      this.currentDate = isValid(this.currentDate)
        ? new Date(this.currentDate)
        : new Date();
      this.render();
    } else {
      this.setSelection();
    }
  }
  render(): void {
    const now = new Date();
    this.currentYear = this.currentDate.getFullYear();
    this.currentMonth = this.currentDate.getMonth();
    this.years = Array.from(
      { length: 25 },
      (_, i) => this.currentYear - 12 + i,
    );
    this.currentEra = this.years[0] + ' – ' + this.years.at(-1);
    const days = eachDayOfInterval({
      start: startOfISOWeek(startOfMonth(this.currentDate)),
      end: endOfISOWeek(endOfMonth(this.currentDate)),
    });
    this.dateCells = days.map((date, i) => {
      const overflow = date.getMonth() !== this.currentMonth;
      return {
        date,
        label: this.hideOverflow && overflow ? '' : String(date.getDate()),
        isoweekday: getISODay(date),
        overflow,
        today: isSameDay(date, now),
        first: i === 0,
        last: i === days.length - 1,
        selected: false,
        selectedStart: false,
        selectedEnd: false,
        period: false,
        holiday:
          this.holidays?.some((holiday) => isSameDay(date, holiday)) ?? false,
      };
    });
    this.setSelection();
    this.cd.markForCheck();
  }
  setSelection(): void {
    const start = startOfDay(this.selectionStart);
    const end = startOfDay(this.selectionEnd ?? this.selectionStart);
    for (const day of this.dateCells) {
      day.selectedStart = isSameDay(day.date, start);
      day.selectedEnd = isSameDay(day.date, end);
      day.selected = day.selectedStart || day.selectedEnd;
      day.period = day.date > start && day.date < end;
    }
    const enabled = this.dateCells.filter(
      (day) => !day.overflow && !this.isDateDisabled(day),
    );
    this.activeDate =
      enabled.find((day) => isSameDay(day.date, this.currentDate)) ??
      enabled.find((day) => day.selected) ??
      enabled[0];
  }
  isDateDisabled(day: RwCalendarDay): boolean {
    return !!(
      (this.hideOverflow && day.overflow) ||
      (this.minDate && day.date < startOfDay(this.minDate)) ||
      (this.maxDate && day.date > startOfDay(this.maxDate))
    );
  }
  onClick(day: RwCalendarDay): void {
    if (!this.isDateDisabled(day)) this.changed.emit(day.date);
  }
  setState(state: RwCalendarViewState): void {
    this.currentState = state;
    this.render();
  }
  navigate(step: number): void {
    this.currentDate =
      this.currentState === 'month'
        ? addMonths(this.currentDate, step)
        : addYears(
            this.currentDate,
            step * (this.currentState === 'years' ? 25 : 1),
          );
    this.render();
  }
  setMonth(value: number): void {
    this.currentDate = setMonth(this.currentDate, value);
    this.setState('month');
    this.focusActive();
  }
  setYear(value: number): void {
    this.currentDate = setYear(startOfMonth(this.currentDate), value);
    this.setState('months');
    this.focusActive();
  }
  onDayKey(event: KeyboardEvent, cell: RwCalendarDay): void {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: 1 - cell.isoweekday,
      End: 7 - cell.isoweekday,
    };
    const offset = steps[event.key];
    const page = event.key === 'PageUp' ? -1 : event.key === 'PageDown' ? 1 : 0;
    if (offset === undefined && !page) return;
    event.preventDefault();
    event.stopPropagation();
    const date = page ? addMonths(cell.date, page) : addDays(cell.date, offset);
    if (
      (this.hideMonthYearSelection && date.getMonth() !== this.currentMonth) ||
      (this.minDate && date < startOfDay(this.minDate)) ||
      (this.maxDate && date > startOfDay(this.maxDate))
    )
      return;
    this.currentDate = date;
    this.render();
    this.focusActive();
  }
  focusActive(): void {
    this.cd.detectChanges();
    this.element.nativeElement
      .querySelector<HTMLElement>(
        '.choices .selected, .rw-calendar-date[tabindex="0"]',
      )
      ?.focus();
  }
}
