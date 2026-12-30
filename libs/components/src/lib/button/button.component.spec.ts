import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { RwIconComponent } from '../icon/icon.component';
import { RwButtonComponent } from './button.component';

describe('RwButtonComponent', () => {
  let component: RwButtonComponent;
  let fixture: ComponentFixture<RwButtonComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwButtonComponent, RwIconComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('supports keyboard activation and blocks it during progress', () => {
    const clicked = jest.fn();
    component.clicked.subscribe(clicked);
    component.timeout = 0;
    component.typeButton = 'quiet';
    fixture.nativeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ' }),
    );
    component.inProgress = true;
    fixture.nativeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter' }),
    );
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('aligns projected labels on request and centers them by default', () => {
    const button = fixture.nativeElement.querySelector('.button');
    expect(button.classList.contains('align-start')).toBe(false);
    fixture.componentRef.setInput('align', 'start');
    fixture.detectChanges();
    expect(button.classList.contains('align-start')).toBe(true);
  });

  it('activates a host click once and ignores auto-repeat and disabled buttons', () => {
    const host = fixture.nativeElement as HTMLElement;
    const click = jest.fn();
    host.addEventListener('click', click);
    fixture.componentRef.setInput('timeout', 0);
    fixture.detectChanges();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    host.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', repeat: true }),
    );
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    host.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(host.tabIndex).toBe(-1);
    expect(host.getAttribute('aria-disabled')).toBe('true');
  });

  it('emits once per inner, projected or host click, even if it does not bubble', () => {
    const clicked = jest.fn();
    component.clicked.subscribe(clicked);
    fixture.componentRef.setInput('timeout', 0);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const body = host.querySelector<HTMLElement>('.button');
    body.dispatchEvent(new Event('click'));
    expect(clicked).toHaveBeenCalledTimes(1);
    body.querySelector('span').click();
    expect(clicked).toHaveBeenCalledTimes(2);
    host.click();
    expect(clicked).toHaveBeenCalledTimes(3);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    body.click();
    host.click();
    expect(clicked).toHaveBeenCalledTimes(3);
  });

  it('resets double confirmation on blur', () => {
    const clicked = jest.fn();
    component.clicked.subscribe(clicked);
    component.double = true;
    const host = fixture.nativeElement as HTMLElement;
    host.click();
    host.dispatchEvent(new FocusEvent('blur'));
    host.click();
    expect(clicked).not.toHaveBeenCalled();
    host.click();
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(component.clickCount).toBe(0);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
