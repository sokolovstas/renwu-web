import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { SelectModelString } from './string';

export class SelectModelIssueGroup extends SelectModelString {
  constructor() {
    const i18n = inject(TranslocoService);
    super(
      ['status', 'priority', 'type', 'resolution'].map((id) => ({
        id,
        label: i18n.translate('core.' + id),
      })),
    );
    this.allowNull = false;
  }
}
