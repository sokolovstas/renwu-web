import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwSettingsService } from '../../settings/settings.service';
import { IssueChangeEvent } from '../issue.model';
import { historyRows } from './history-changes';
import { IssueHistoryItemComponent } from './history-item.component';

function event(
  field_name: string,
  old_value: unknown,
  new_value: unknown,
): IssueChangeEvent {
  return {
    type: 'issue_update',
    fields_changes: [{ field_name, old_value, new_value }],
  } as IssueChangeEvent;
}

describe('Issue history', () => {
  it('accepts modern seconds, legacy milliseconds and cleared dates', () => {
    expect(
      historyRows(event('estimated_time', { duration: 14400000 }, 28800)),
    ).toEqual([
      expect.objectContaining({
        before: { seconds: 14400, estimate: true },
        after: { seconds: 28800, estimate: true },
      }),
    ]);
    expect(historyRows(event('time_logged', 3600, 0))[0].after.seconds).toBe(0);
    expect(
      historyRows(event('date_start', { time: '2026-12-30' }, '2027-01-01'))[0],
    ).toMatchObject({
      before: { date: '2026-12-30' },
      after: { date: '2027-01-01' },
    });
    expect(
      historyRows(event('date_end', '2026-12-30', null))[0].after,
    ).toBeUndefined();
  });
  it('keeps all linked issues including multiple additions and either id key', () => {
    const link = (key: string) => ({ key, id: key });
    const rows = historyRows(
      event(
        'links',
        { related: [{ _id: 'A', key: 'A' }, link('B')] },
        { related: [link('A'), link('C'), link('D')] },
      ),
      '_id',
    );
    expect(rows.map((row) => row.after?.issue.key)).toEqual([
      'C',
      'D',
      undefined,
    ]);
    expect(rows[2].before.issue.key).toBe('B');
  });
  it('preserves changed todos, removed assignees and partial time logs', () => {
    expect(
      historyRows(
        event(
          'todos',
          [{ description: 'A' }],
          [{ description: 'A', is_done: true }],
        ),
      )[0],
    ).toMatchObject({ before: { text: '○ A' }, after: { text: '✓ A' } });
    expect(
      historyRows(event('assignes', [{ id: 'u', full_name: 'Ann' }], null))[0]
        .before.user.id,
    ).toBe('u');
    expect(
      historyRows(
        event(
          'time_logs',
          [
            {
              date_created: { time: '2026-11-01' },
              value: { duration: 30000 },
            },
          ],
          [null, { date_created: '2026-11-01', value: 60 }],
        ),
      )[0],
    ).toMatchObject({ before: { seconds: 30 }, after: { seconds: 60 } });
  });
  it('renders changes literally and never turns task text into markup', () => {
    TestBed.configureTestingModule({
      imports: [IssueHistoryItemComponent],
      providers: [
        provideRouter([]),
        { provide: RwSettingsService, useValue: { user: {} } },
      ],
    });
    const fixture = TestBed.createComponent(IssueHistoryItemComponent);
    fixture.componentRef.setInput(
      'value',
      event('description', 'hello', '<b>label</b> & 5'),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('b')).toBeNull();
    expect(fixture.nativeElement.querySelector('ins').textContent).toContain(
      '<b>label</b>',
    );
    fixture.componentRef.setInput('value', event('title', 'A', 'B'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('del').textContent).toBe('A');
  });
  it('uses a full replacement for long edits and a summary when a record is incomplete', () => {
    expect(
      historyRows(event('description', 'a'.repeat(51000), 'new'))[0].diff,
    ).toHaveLength(2);
    expect(historyRows(event('title', null, {}))).toEqual([
      { label: 'core.history-updated' },
    ]);
    expect(historyRows(null)).toEqual([]);
  });
});
