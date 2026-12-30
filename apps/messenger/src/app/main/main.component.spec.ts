import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import { RwMessageService } from '@renwu/messaging';
import { of, Subject } from 'rxjs';
import { MainComponent } from './main.component';

describe('MainComponent', () => {
  let fixture: ComponentFixture<MainComponent>;
  const params = new Subject<ReturnType<typeof convertToParamMap>>();
  const getDestination = jest.fn();

  beforeEach(async () => {
    getDestination.mockReset();
    await TestBed.configureTestingModule({
      imports: [MainComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        {
          provide: RwMessageService,
          useValue: {
            getDestination,
          },
        },
        { provide: RwSidebarService, useValue: { scrollToMain: jest.fn() } },
      ],
    })
      .overrideComponent(MainComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(MainComponent);
  });

  it('does not resolve the placeholder as a real chat', () => {
    params.next(convertToParamMap({ destinationId: '0' }));
    expect(fixture.componentInstance.chat().state).toBe('empty');
    expect(getDestination).not.toHaveBeenCalled();
  });
  it('keeps the composer closed until both the chat and thread have resolved', () => {
    const pending = new Subject<unknown>();
    getDestination
      .mockReturnValueOnce(of({ id: 'chat' }))
      .mockReturnValueOnce(pending)
      .mockReturnValueOnce(of({ id: 'other' }));
    params.next(convertToParamMap({ destinationId: 'chat:thread' }));
    expect(fixture.componentInstance.chat().state).toBe('loading');
    params.next(convertToParamMap({ destinationId: 'other' }));
    pending.next({ id: 'thread' });
    pending.complete();
    expect(fixture.componentInstance.chat()).toMatchObject({
      state: 'ready',
      thread: { id: 'other' },
    });
  });
  it('can retry an unavailable chat without switching routes', () => {
    getDestination
      .mockReturnValueOnce(of(null))
      .mockReturnValueOnce(of({ id: 'chat' }));
    params.next(convertToParamMap({ destinationId: 'chat' }));
    expect(fixture.componentInstance.chat().state).toBe('failed');
    fixture.componentInstance.retry.next();
    expect(fixture.componentInstance.chat()).toMatchObject({
      state: 'ready',
      thread: { id: 'chat' },
    });
  });
});
