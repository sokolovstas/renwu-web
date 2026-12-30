jest.mock('@floating-ui/dom', () => ({
  ...jest.requireActual('@floating-ui/dom'),
  computePosition: jest.fn(),
  autoUpdate: jest.fn((_anchor, _target, update) => {
    update();
    return jest.fn();
  }),
}));

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  autoUpdate,
  computePosition,
  ComputePositionReturn,
} from '@floating-ui/dom';
import { RwTooltipContainerComponent } from './tooltip-container/tooltip-container.component';
import { RwTooltipService } from './tooltip.service';

@Component({ template: '{{ label }}' })
class CustomHint {
  label = '';
}

describe('RwTooltipService', () => {
  let service: RwTooltipService;
  let anchor: HTMLElement;
  let setPosition: (position: ComputePositionReturn) => void;
  const position: ComputePositionReturn = {
    x: 64,
    y: 131,
    placement: 'bottom',
    strategy: 'absolute',
    middlewareData: {},
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RwTooltipContainerComponent, CustomHint],
    });
    const container = TestBed.createComponent(RwTooltipContainerComponent);
    container.detectChanges();
    service = TestBed.inject(RwTooltipService);
    anchor = container.nativeElement;
    jest
      .spyOn(anchor, 'getClientRects')
      .mockReturnValue([new DOMRect(4, 10, 40, 20)] as unknown as DOMRectList);
    jest.mocked(computePosition).mockReturnValue(
      new Promise((resolve) => {
        setPosition = resolve;
      }),
    );
  });

  it.each(['plain', 'custom'])(
    'keeps %s hints hidden until coordinates are ready',
    async (kind) => {
      const tooltip =
        kind === 'plain'
          ? service.add('Review')
          : service.addWithType(CustomHint, { label: 'Review' });
      const host: HTMLElement = tooltip.componentRef.location.nativeElement;
      expect(host.style.visibility).toBe('hidden');
      service.place(tooltip, anchor);
      expect(host.textContent).toContain('Review');
      expect(host.style.visibility).toBe('hidden');
      setPosition(position);
      await Promise.resolve();
      expect(host.style.left).toBe('64px');
      expect(host.style.top).toBe('131px');
      expect(host.style.visibility).toBe('');
      service.remove(tooltip);
    },
  );

  it('keeps the latest position if a previous measurement finishes last', async () => {
    const tooltip = service.add('A');
    const host: HTMLElement = tooltip.componentRef.location.nativeElement;
    service.place(tooltip, anchor);
    const update = jest.mocked(autoUpdate).mock.lastCall[2];
    jest.mocked(computePosition).mockResolvedValueOnce(position);
    update();
    await Promise.resolve();
    expect(host.style.left).toBe('64px');
    setPosition({ ...position, x: 0, y: 0 });
    await Promise.resolve();
    expect(host.style.left).toBe('64px');
    expect(host.style.top).toBe('131px');
    service.remove(tooltip);
  });

  it('ignores a late placement after a hint is removed', async () => {
    const tooltip = service.add('A');
    const second = service.add('B');
    const host: HTMLElement = tooltip.componentRef.location.nativeElement;
    service.place(tooltip, anchor);
    service.removeAll();
    setPosition(position);
    await Promise.resolve();
    expect(service.tooltips).toHaveLength(0);
    expect(second.componentRef.hostView.destroyed).toBe(true);
    expect(host.style.visibility).toBe('hidden');
    expect(host.style.top).toBe('');
  });

  it('does not show a hint when its trigger became hidden', async () => {
    const tooltip = service.add('A');
    service.place(tooltip, anchor);
    jest
      .mocked(anchor.getClientRects)
      .mockReturnValue([] as unknown as DOMRectList);
    setPosition(position);
    await Promise.resolve();
    expect(tooltip.componentRef.location.nativeElement.style.visibility).toBe(
      'hidden',
    );
    service.remove(tooltip);
  });
});
