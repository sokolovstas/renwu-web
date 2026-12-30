import { EventEmitter, Injectable, Output, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RwWebsocketService } from '../websocket/websocket.service';

type Timer = ReturnType<typeof globalThis.setTimeout>;

export class Loader {
  progress: number;
  onSetProgress: (value: number) => void;
  timeout: Timer;

  setProgress(value: number): void {
    this.progress = value;
    if (this.onSetProgress) {
      this.onSetProgress(value);
    }
    globalThis.clearTimeout(this.timeout);
    if (value !== 100) {
      this.timeout = globalThis.setTimeout(() => {
        this.setProgress(100);
      }, 60000);
    }
  }
}

@Injectable({
  providedIn: 'root',
})
export class RwLoaderService {
  private websocketService = inject(RwWebsocketService);

  @Output()
  loadingProgress = new EventEmitter<number>();

  loaderState = new BehaviorSubject<'none' | 'start' | 'hidden'>('none');
  workbotState = new BehaviorSubject<'none' | 'start' | 'hidden'>('none');
  loadingNoneTimeout?: Timer;
  private loaderStarted = false;

  workbotNoneTimeout?: Timer;

  startTimeout?: Timer;
  private publishTimer?: Timer;

  loaders: Loader[] = [];

  constructor() {
    this.websocketService.workbot.subscribe((event) => {
      if (event.type === 'start') {
        this.setWorkbot(true);
      }
      if (event.type === 'end') {
        this.setWorkbot(false);
      }
    });
  }

  setLoader(): Loader {
    const loader = new Loader();
    loader.progress = 0;
    loader.onSetProgress = () => {
      this.updateProgress();
    };
    loader.timeout = globalThis.setTimeout(() => {
      loader.setProgress(100);
    }, 60000);

    if (!this.loaders.length) {
      // A short request should never flash a global spinner over its page.
      this.startTimeout = globalThis.setTimeout(() => {
        this.loaderStarted = true;
        this.updateProgress();
      }, 300);
    }
    this.loaders.push(loader);
    return loader;
  }

  updateProgress(): void {
    if (!this.loaders.length) return;
    const progress =
      this.loaders.reduce((total, loader) => total + loader.progress, 0) /
      this.loaders.length;
    const finished = progress === 100;
    if (finished) {
      this.loaders = [];
      globalThis.clearTimeout(this.startTimeout);
    }
    if (!this.loaderStarted) return;
    if (finished) this.loaderStarted = false;

    // HTTP teardown can run during route change detection. Publish the class
    // and width together on the next turn, dropping stale intermediate values.
    globalThis.clearTimeout(this.publishTimer);
    this.publishTimer = globalThis.setTimeout(() => {
      this.setLoading(!finished);
      this.loadingProgress.next(progress);
    }, 0);
  }

  setLoading(value: boolean): void {
    globalThis.clearTimeout(this.loadingNoneTimeout);
    if (!value) {
      this.loaderState.next('hidden');
      this.loadingNoneTimeout = globalThis.setTimeout(() => {
        this.loaderState.next('none');
      }, 500);
    } else {
      this.loaderState.next('start');
    }
  }

  setWorkbot(value: boolean): void {
    globalThis.clearTimeout(this.workbotNoneTimeout);
    if (!value) {
      this.workbotState.next('hidden');
      this.workbotNoneTimeout = globalThis.setTimeout(() => {
        this.workbotState.next('none');
      }, 500);
    } else {
      this.workbotState.next('start');
    }
  }
}
