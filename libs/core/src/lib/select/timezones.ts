import { Injectable } from '@angular/core';
import { SelectModelString } from './string';
import timezone from './timezones.json';

// The settings endpoint validates time.LoadLocation names, not Windows display labels.
const names = new Set(
  Intl.supportedValuesOf?.('timeZone') ?? timezone.flatMap((zone) => zone.utc),
);
names.delete('UTC');
names.delete('Etc/UTC');
const options = ['Etc/UTC', 'UTC', ...Array.from(names).sort()].map((id) => ({
  id,
  label: id,
}));

@Injectable()
export class SelectModelTimezone extends SelectModelString {
  constructor() {
    super(options);
    // Preserve an existing alias on systems with an older time zone database.
    this.loadSelected = false;
  }
}
