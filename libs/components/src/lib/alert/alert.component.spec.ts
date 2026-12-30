import { TestBed } from '@angular/core/testing';
import { RwAlertComponent } from './alert.component';
import { RwAlertService } from './alert.service';

describe('RwAlertComponent', () => {
  it('keeps text literal, traps focus and cancels a destructive dialog on Escape', async () => {
    const service = TestBed.inject(RwAlertService);
    const reply = jest.fn();
    service
      .confirm('Remove <b>task</b>?', 'Description', true, 'Remove', 'Cancel')
      .subscribe(reply);
    const fixture = TestBed.createComponent(RwAlertComponent);
    fixture.componentRef.setInput('alert', service.current);
    fixture.detectChanges();
    await Promise.resolve();
    const root = fixture.nativeElement as HTMLElement;
    const cancel = root.querySelector('.cancel');
    expect(root.querySelector('h2').textContent).toContain('<b>task</b>');
    expect(document.activeElement).toBe(cancel);
    cancel.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(document.activeElement).toBe(root.querySelector('.accept'));
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ affirmative: false }),
    );
  });
  it('submits the last prompt keystroke and does not fire the next shortcut', async () => {
    const service = TestBed.inject(RwAlertService);
    const reply = jest.fn();
    service.prompt('Title', '').subscribe(reply);
    const fixture = TestBed.createComponent(RwAlertComponent);
    fixture.componentRef.setInput('alert', service.current);
    fixture.detectChanges();
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input');
    input.value = 'April';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ affirmative: true, value: 'April' }),
    );
  });
  it('settles the pending confirmation on a backdrop click', () => {
    const service = TestBed.inject(RwAlertService);
    const reply = jest.fn();
    service.confirm('Discard?', '').subscribe(reply);
    const fixture = TestBed.createComponent(RwAlertComponent);
    fixture.componentRef.setInput('alert', service.current);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.alert-background').click();
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ affirmative: false }),
    );
  });
});
