import { RwDurationToStringPipe } from './duration-to-string.pipe';

describe('RwDurationToStringPipe', () => {
  it('create an instance', () => {
    expect(new RwDurationToStringPipe()).toBeTruthy();
  });

  it('formats workday fractions and leaves zero unset', () => {
    const pipe = new RwDurationToStringPipe();
    expect(pipe.transform(0, 'workdays')).toBe('-');
    expect(pipe.transform(3600, 'workdays')).toBe('0.125d');
    expect(pipe.transform(14400, 'workdays')).toBe('0.5d');
    expect(pipe.transform(43200, 'workdays')).toBe('1.5d');
    expect(pipe.transform(36000, 'workdays', 10)).toBe('1d');
  });

  it('returns dash for zero', () => {
    const pipe = new RwDurationToStringPipe();
    expect(pipe.transform(0, 'normalize')).toBe('-');
  });
});
