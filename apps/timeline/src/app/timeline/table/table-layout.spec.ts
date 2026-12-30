import { timelineTableLayout } from './table-layout';

describe('timeline table layout', () => {
  it('starts at the chart on a phone even with a large saved table', () => {
    expect(timelineTableLayout(390, 800, true, false)).toEqual({
      compact: true,
      width: 0,
    });
    expect(timelineTableLayout(320, 800, true, true).width).toBe(274);
    expect(timelineTableLayout(0, 800, true, true).width).toBe(0);
  });

  it('keeps space for the chart and restores the desktop preference', () => {
    expect(timelineTableLayout(720, 800, true, false).width).toBe(440);
    expect(timelineTableLayout(1200, 800, true, false).width).toBe(800);
    expect(timelineTableLayout(1200, 800, false, true).width).toBe(0);
  });
});
