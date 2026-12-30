import { Injectable, OnDestroy, signal } from '@angular/core';
import { ToastData } from './toast/toast.component';

@Injectable({ providedIn: 'root' })
export class RwToastService implements OnDestroy {
  private readonly entries = signal<ToastData[]>([]);
  private readonly timers = new Map<ToastData, ReturnType<typeof setTimeout>>();

  get toasts(): readonly ToastData[] {
    return this.entries();
  }

  error(text: string) {
    this.add({ level: 'error', persistant: true, text });
  }
  warn(text: string) {
    this.add({ level: 'warn', persistant: true, text });
  }
  info(text: string) {
    this.add({ level: 'info', timeout: 3000, text });
  }
  success(text: string) {
    this.add({ level: 'success', timeout: 3000, text });
  }

  add(toast: ToastData) {
    if (
      !toast.text ||
      this.toasts.some(
        (item) => item.text === toast.text && item.level === toast.level,
      )
    )
      return;
    toast.handler?.();
    this.entries.update((list) => [...list, toast]);
    if (!toast.persistant) {
      this.timers.set(
        toast,
        setTimeout(() => this.close(toast), toast.timeout ?? 3000),
      );
    }
  }
  clear(text: string) {
    for (const toast of this.toasts) {
      if (toast.text === text) this.close(toast);
    }
  }
  close(toast: ToastData) {
    clearTimeout(this.timers.get(toast));
    this.timers.delete(toast);
    this.entries.update((list) => list.filter((item) => item !== toast));
  }
  ngOnDestroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }
}
