import { inject, TestBed } from '@angular/core/testing';
import { RwWebsocketService } from '../websocket/websocket.service';
import { RwLoaderService } from './loader.service';

describe('LoaderService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });
  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [RwLoaderService, RwWebsocketService],
    });
  });

  it('should be created', inject(
    [RwLoaderService],
    (service: RwLoaderService) => {
      expect(service).toBeTruthy();
    },
  ));

  it('does not flash progress for a short burst of parallel loads', () => {
    const service = TestBed.inject(RwLoaderService);
    const states: string[] = [];
    service.loaderState.subscribe((s) => states.push(s));
    const first = service.setLoader();
    const second = service.setLoader();
    first.setProgress(100);
    jest.advanceTimersByTime(120);
    second.setProgress(100);
    jest.advanceTimersByTime(600);
    expect(states).toEqual(['none']);
    expect(service.loaders).toHaveLength(0);
  });
  it('publishes progress and visibility together after change detection', () => {
    const service = TestBed.inject(RwLoaderService);
    const updates: unknown[] = [];
    service.loadingProgress.subscribe((n) =>
      updates.push([service.loaderState.value, n]),
    );
    const first = service.setLoader();
    const second = service.setLoader();
    jest.advanceTimersByTime(301);
    expect(updates).toEqual([['start', 0]]);
    first.setProgress(100);
    jest.advanceTimersByTime(1);
    expect(updates.at(-1)).toEqual(['start', 50]);
    second.setProgress(100);
    expect(service.loaderState.value).toBe('start');
    jest.advanceTimersByTime(1);
    expect(updates.at(-1)).toEqual(['hidden', 100]);
    jest.advanceTimersByTime(500);
    expect(service.loaderState.value).toBe('none');
  });
});
