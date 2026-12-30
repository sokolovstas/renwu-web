import { parseRelativeDate } from './dates';
describe('parseRelativeDate', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 30, 12, 45, 13));
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('rounds now to whole local days and uses Monday as the first day of a calendar week', () => {
    expect(parseRelativeDate('now/d', 'from')).toEqual(new Date(2026, 11, 30));
    expect(parseRelativeDate('now/d', 'to')).toEqual(
      new Date(2026, 11, 30, 23, 59, 59, 999),
    );
    expect(parseRelativeDate('now/w', 'from')).toEqual(new Date(2026, 11, 28));
    expect(parseRelativeDate('now/M', 'from')).toEqual(new Date(2026, 11, 1));
  });
  it('keeps relative offsets independent from rounding units', () => {
    expect(parseRelativeDate('now-3h/d', 'from')).toEqual(
      new Date(2026, 11, 30),
    );
    expect(parseRelativeDate('-2d', 'from')).toEqual(
      new Date(2026, 11, 28, 12, 45, 13),
    );
    expect(parseRelativeDate('-d/d', 'to')).toEqual(
      new Date(2026, 11, 29, 23, 59, 59, 999),
    );
  });
  it.each(['unknown', 'nowhere', '1+2h', '-3days', '2027-01-01', ''])(
    'rejects %s without replacing it with today',
    (value) => {
      expect(parseRelativeDate(value).getTime()).toBeNaN();
    },
  );
});
