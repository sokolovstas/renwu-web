import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ShortcutServiceStub } from '../../../test/shortcut-service-stub';
import { RwShortcutService } from '../../shortcut/shortcut.service';
import { RwModalService } from '../modal.service';
import { RwModalComponent } from './modal.component';

describe('RwModalComponent', () => {
  let component: RwModalComponent;
  let fixture: ComponentFixture<RwModalComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwModalComponent],
      providers: [
        {
          provide: RwModalService,
          useClass: class {
            registerModal = () => {
              return;
            };
            close = () => {
              return;
            };
          },
        },
        {
          provide: RwShortcutService,
          useClass: ShortcutServiceStub,
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('identifies the dialog and closes it once on Escape unless handled inside it', () => {
    const close = jest.spyOn(component.modalService, 'close');
    component.state = 'show';
    const dialog = fixture.nativeElement.querySelector('[role=dialog]');
    expect(dialog.getAttribute('aria-labelledby')).toBe(
      fixture.nativeElement.querySelector('.rw-modal-title').id,
    );
    const handled = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    handled.preventDefault();
    dialog.dispatchEvent(handled);
    expect(close).not.toHaveBeenCalled();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(close).toHaveBeenCalledTimes(1);
  });
});
