import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '../button/button.component';
import { RwTextInputComponent } from '../text-input/text-input.component';
import { AlertButton, AlertInstance, RwAlertService } from './alert.service';

let nextAlertId = 0;
@Component({
  selector: 'rw-alert',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwTextInputComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './alert.component.html',
  styleUrl: './alert.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwAlertComponent implements OnChanges, OnDestroy {
  private readonly service = inject(RwAlertService);
  private readonly opener = document.activeElement as HTMLElement;
  readonly id = 'rw-alert-' + ++nextAlertId;
  @Input() alert: AlertInstance;
  @ViewChild('panel', { static: true }) panel: ElementRef<HTMLElement>;

  ngOnChanges(): void {
    const shown = this.alert;
    if (shown?.state !== 'show') return;
    queueMicrotask(() => {
      const root = this.panel?.nativeElement;
      if (!root?.isConnected || shown !== this.alert) return;
      const initial = root.querySelector<HTMLElement>(
        shown.type === 'prompt'
          ? 'input'
          : shown.isAttention
            ? '.cancel'
            : '.accept',
      );
      (initial ?? root).focus({ preventScroll: true });
    });
  }
  ngOnDestroy(): void {
    if (
      this.opener?.isConnected &&
      !this.opener.closest('[inert]') &&
      (this.panel?.nativeElement.contains(document.activeElement) ||
        document.activeElement === document.body)
    )
      this.opener.focus({ preventScroll: true });
  }
  onKeydown(event: KeyboardEvent): void {
    // Keep the decision local to this dialog, including when a modal is open behind it.
    if (['Enter', 'Escape', 'Tab'].includes(event.key)) event.stopPropagation();
    if (
      event.isComposing ||
      (event.defaultPrevented && !(event.target instanceof HTMLInputElement)) ||
      this.alert.state !== 'show'
    )
      return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.service.close();
    } else if (event.key === 'Enter' && this.alert.type === 'prompt') {
      event.preventDefault();
      this.choose(this.alert.buttons.find((button) => button.affirmative));
    } else if (event.key === 'Tab') {
      const root = this.panel.nativeElement;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>('input, rw-button'),
      );
      const first = items.at(0),
        last = items.at(-1);
      if (
        document.activeElement === root ||
        document.activeElement === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }
  choose(button: AlertButton): void {
    this.service.close(
      this.alert.type === 'prompt'
        ? { ...button, value: this.alert.defaultValue }
        : button,
    );
  }
  backdrop(): void {
    if (this.alert.closeByClickBackground)
      this.service.close(undefined, this.alert.clickByBackgroundIsNo);
  }
}
