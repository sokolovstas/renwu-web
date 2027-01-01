import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RwIconComponent } from '@renwu/components';

/** Keep the native link (and its relative router outlet) on the caller. */
@Component({
  selector: 'a[renwuSidebarBack]',
  standalone: true,
  imports: [RwIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <rw-icon icon="keyboard_arrow_left" size="normal" aria-hidden="true" />
    <span><ng-content /></span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      min-height: 36px;
      padding-inline: 6px 10px;
      border-radius: 8px;
      color: var(--gray-700);
      font-size: 14px;
      font-weight: 500;
      line-height: 1.3;
    }
    :host(:hover),
    :host(:focus-visible) {
      color: var(--nav-active);
      background-color: var(--gray-200);
    }
    rw-icon {
      flex: none;
    }
    span {
      overflow-wrap: anywhere;
    }
  `,
})
export class RwSidebarBackComponent {}
