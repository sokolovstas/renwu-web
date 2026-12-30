import {
  add,
  endOfDay,
  endOfHour,
  endOfMinute,
  endOfMonth,
  endOfQuarter,
  endOfSecond,
  endOfWeek,
  endOfISOWeek,
  endOfYear,
  startOfDay,
  startOfHour,
  startOfMinute,
  startOfMonth,
  startOfQuarter,
  startOfSecond,
  startOfWeek,
  startOfISOWeek,
  startOfYear,
} from 'date-fns';

export function parseRelativeDate(
  value: string,
  type: 'from' | 'to' | '' = '',
): Date {
  const match = /^(now)?(?:([-+])(\d*)\s*([mMyhdw]))?(?:\/([mMyhdwq]))?$/.exec(
    value.trim(),
  );
  if (!match || (!match[1] && !match[2])) return new Date(NaN);
  const [, , sign, digits, unit, rounding] = match;
  const offset = (sign === '-' ? -1 : 1) * Number(digits || 1);
  const units = {
    m: 'minutes',
    M: 'months',
    y: 'years',
    h: 'hours',
    d: 'days',
    w: 'weeks',
  } as const;
  const date = unit
    ? add(new Date(), { [units[unit as keyof typeof units]]: offset })
    : new Date();
  if (!rounding || !type) return date;
  if (rounding === 'w')
    return type === 'from' ? startOfISOWeek(date) : endOfISOWeek(date);
  return type === 'from'
    ? startOf(date, rounding as TimeUnit)
    : endOf(date, rounding as TimeUnit);
}

export type TimeUnit =
  | 'year'
  | 'y'
  | 'month'
  | 'M'
  | 'week'
  | 'w'
  | 'day'
  | 'd'
  | 'hour'
  | 'h'
  | 'minute'
  | 'm'
  | 'second'
  | 's'
  | 'quarter'
  | 'q';
export function startOf(date: Date, unit: TimeUnit): Date {
  switch (unit) {
    case 'y':
    case 'year':
      return startOfYear(date);
    case 'quarter':
    case 'q':
      return startOfQuarter(date);
    case 'month':
    case 'M':
      return startOfMonth(date);
    case 'week':
    case 'w':
      return startOfWeek(date);
    case 'day':
    case 'd':
      return startOfDay(date);
    case 'hour':
    case 'h':
      return startOfHour(date);
    case 'minute':
    case 'm':
      return startOfMinute(date);
    case 'second':
    case 's':
      return startOfSecond(date);
  }
}

export function endOf(date: Date, unit: TimeUnit): Date {
  switch (unit) {
    case 'y':
    case 'year':
      return endOfYear(date);
    case 'quarter':
    case 'q':
      return endOfQuarter(date);
    case 'month':
    case 'M':
      return endOfMonth(date);
    case 'week':
    case 'w':
      return endOfWeek(date);
    case 'day':
    case 'd':
      return endOfDay(date);
    case 'hour':
    case 'h':
      return endOfHour(date);
    case 'minute':
    case 'm':
      return endOfMinute(date);
    case 'second':
    case 's':
      return endOfSecond(date);
  }
}
