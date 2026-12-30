import { AppDateFormat, RwDatePipe } from '@renwu/components';
import { SelectModelDateFormat } from './preferences';
import { SelectModelTimezone } from './timezones';

describe('Profile options', () => {
  it('accepts the backend default and legacy time zone aliases without sending a display label', async () => {
    const zones = new SelectModelTimezone();
    const ids = zones.staticData.map((zone) => zone.id);
    expect(ids).toEqual(
      expect.arrayContaining(['Etc/UTC', 'UTC', 'Europe/Moscow']),
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.some((id) => String(id).startsWith('(UTC'))).toBe(false);
    await zones.setData('Etc/UTC');
    expect(zones.getData()).toBe('Etc/UTC');
    zones.search('moscow');
    await Promise.resolve();
    expect(zones.list.value[0].id).toBe('Europe/Moscow');
    zones.select(0);
    expect(zones.getData()).toBe('Europe/Moscow');
  });
  it('shows the server default date format and uses the same locale in dates', async () => {
    const formats = new SelectModelDateFormat();
    await formats.setData('en-gb');
    expect(formats.getData()).toBe(AppDateFormat.EN_GB);
    await RwDatePipe.setLocale('en-gb' as AppDateFormat);
    expect(RwDatePipe.locale.code).toBe('en-GB');
    await formats.setData('en-us');
    expect(formats.getData()).toBe(AppDateFormat.EN_US);
  });
});
