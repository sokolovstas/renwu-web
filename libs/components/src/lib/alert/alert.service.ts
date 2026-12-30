import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { BehaviorSubject, Observable, Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class RwAlertService {
  private readonly i18n = inject(TranslocoService);
  readonly current$ = new BehaviorSubject<AlertInstance | null>(null);
  private result = new Subject<AlertButton>();
  get current(): AlertInstance | null {
    return this.current$.value;
  }

  alert(title: string, text: string): Observable<AlertButton> {
    return this.open({
      type: 'alert',
      title,
      text,
      state: 'show',
      buttons: [{ label: 'OK', affirmative: true }],
    });
  }
  prompt(
    title: string,
    text: string,
    defaultValue = '',
  ): Observable<AlertButton> {
    return this.open({
      type: 'prompt',
      title,
      text,
      defaultValue,
      state: 'show',
      buttons: [
        { label: this.i18n.translate('components.cancel'), affirmative: false },
        { label: 'OK', affirmative: true },
      ],
    });
  }
  confirm(
    title: string,
    text: string,
    isAttention = false,
    labelYES = this.i18n.translate('components.confirm'),
    labelNO = this.i18n.translate('components.cancel'),
    closeByClickBackground = true,
    clickByBackgroundIsNo = true,
    width: number = null,
  ): Observable<AlertButton> {
    return this.open({
      type: 'confirm',
      title,
      text,
      state: 'show',
      closeByClickBackground,
      clickByBackgroundIsNo,
      isAttention,
      width,
      buttons: [
        { label: labelNO, affirmative: false },
        { label: labelYES, affirmative: true, isAttention },
      ],
    });
  }

  private open(dialog: AlertInstance): Observable<AlertButton> {
    if (this.current?.state === 'show') this.close();
    const result = (this.result = new Subject<AlertButton>());
    this.current$.next(dialog);
    return result.asObservable();
  }

  close(button?: AlertButton, emit = true): void {
    const current = this.current;
    if (current?.state !== 'show') return;
    const result = this.result;
    const closing: AlertInstance = { ...current, state: 'void' };
    this.current$.next(closing);
    if (emit)
      result.next(
        button ??
          current.buttons.find((b) => !b.affirmative) ??
          current.buttons[0],
      );
    result.complete();
    // A subscriber can synchronously open the next dialog.
    globalThis.setTimeout(() => {
      if (this.current === closing) this.current$.next(null);
    }, 160);
  }
}
export interface AlertButton {
  label: string;
  affirmative?: boolean;
  isAttention?: boolean;
  class?: string;
  value?: string;
}
export interface AlertInstance {
  type: 'alert' | 'prompt' | 'confirm';
  buttons: AlertButton[];
  title: string;
  text: string;
  state: 'show' | 'void';
  closeByClickBackground?: boolean;
  clickByBackgroundIsNo?: boolean;
  isAttention?: boolean;
  defaultValue?: string;
  width?: number;
}
