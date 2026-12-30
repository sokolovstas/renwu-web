import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { RwToastContainerComponent } from './toast-container.component';
import { RwToastService } from '../toast.service';
import { ToastData } from '../toast/toast.component';

describe('RwToastContainerComponent', () => {
  let fixture: ComponentFixture<RwToastContainerComponent>;
  let toastService: RwToastService;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwToastContainerComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwToastContainerComponent);
    toastService = TestBed.inject(RwToastService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('does not close an error toast on body click', () => {
    const close = jest.spyOn(toastService, 'close');
    const toast: ToastData = {
      text: 'failed',
      level: 'error',
      persistant: true,
    };
    fixture.componentInstance.clickToast(toast);
    expect(close).not.toHaveBeenCalled();
  });

  it('closes a success toast on body click', () => {
    const close = jest.spyOn(toastService, 'close');
    const toast: ToastData = {
      text: 'saved',
      level: 'success',
    };
    fixture.componentInstance.clickToast(toast);
    expect(close).toHaveBeenCalledWith(toast);
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('removes a success toast after the timeout without requiring a new click', () => {
    jest.useFakeTimers();
    toastService.success('saved');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('saved');
    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.rw-toast-container__list'),
    ).toBeNull();
  });
  it('does not dismiss an unrelated error when an earlier success was already closed', () => {
    jest.useFakeTimers();
    toastService.success('saved');
    toastService.clear('saved');
    toastService.error('failed');
    jest.advanceTimersByTime(5000);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[role=alert]').textContent,
    ).toContain('failed');
    fixture.nativeElement.querySelector('.item-close').click();
    fixture.detectChanges();
    expect(toastService.toasts).toHaveLength(0);
  });
});
