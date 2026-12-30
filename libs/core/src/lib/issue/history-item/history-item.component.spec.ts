import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwSettingsService } from '../../settings/settings.service';
import { IssueChangeEvent } from '../issue.model';
import { historyPreview, historyRows } from './history-changes';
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
  it('recovers typed field values from nested BSON documents without treating arrays as objects', () => {
    const doc = (value: Record<string, unknown>) =>
      Object.entries(value).map(([Key, Value]) => ({ Key, Value }));
    const existing = doc({ _id: 'one', key: 'T-1' });
    const linked = doc({ id: 'two', key: 'T-2', title: 'Related' });
    expect(
      historyRows(
        event(
          'links',
          doc({ related: [existing] }),
          doc({ related: [existing, linked] }),
        ),
        '_id',
      ),
    ).toEqual([
      {
        label: 'core.history-link-related',
        after: { issue: { id: 'two', key: 'T-2', title: 'Related' } },
      },
    ]);
    const status = { label: 'Open', color: '#00f' };
    expect(
      historyRows(event('status', null, doc(status)))[0].after.status,
    ).toEqual(status);
    expect(
      historyRows(
        event('assignes', null, [doc({ id: 'a', full_name: 'Ada' })]),
      )[0].after.user.id,
    ).toBe('a');
    expect(
      historyRows(event('labels', null, ['One', 'Two'])).map(
        (row) => row.after.text,
      ),
    ).toEqual(['One', 'Two']);
  });

  it('identifies known changes without inventing users or exposing raw records', () => {
    expect(historyRows(event('links', {}, {}))).toEqual([
      { label: 'core.history-item-field-links' },
    ]);
    expect(historyRows(event('assignes', [], []))).toEqual([
      { label: 'core.history-item-field-assignee' },
    ]);
    expect(
      historyRows(event('reporter', null, { full_name: 'Ada' }))[0].after,
    ).toEqual({ text: 'Ada' });
    expect(historyRows(event('unknown', null, { private: true }))).toEqual([
      { label: 'core.history-updated' },
    ]);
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
  it('keeps adjacent edits and both halves of a long replacement in previews', () => {
    const lead = 'Подробный план. '.repeat(50);
    const phrase = historyRows(
      event('description', lead + 'в четверг', lead + 'во вторник'),
    )[0];
    const excerpt = historyPreview(phrase.diff)
      .map((part) => part.value)
      .join('');
    expect(excerpt).toContain('четверг');
    expect(excerpt).toContain('вторник');
    expect(excerpt.length).toBeLessThan(180);
    const full = historyRows(
      event('description', '🚀'.repeat(301), '🌙'.repeat(300)),
    )[0];
    const preview = historyPreview(full.diff);
    expect(preview[0].removed).toBeTruthy();
    expect(preview[1].added).toBeTruthy();
    expect(preview[1].value).toContain('🌙');
    expect(
      historyPreview(historyRows(event('title', 'Small', 'Edit'))[0].diff),
    ).toBeUndefined();
  });

  it('previews the actual edit and lets the reader open and collapse the complete description', () => {
    TestBed.configureTestingModule({
      imports: [IssueHistoryItemComponent],
      providers: [
        provideRouter([]),
        { provide: RwSettingsService, useValue: { user: {} } },
      ],
    });
    const fixture = TestBed.createComponent(IssueHistoryItemComponent);
    const lead = 'Beginning ' + 'context '.repeat(100);
    const change = event('description', lead + 'yesterday', lead + 'today');
    fixture.componentRef.setInput('value', change);
    fixture.detectChanges();
    const root = fixture.nativeElement;
    expect(root.textContent).toContain('Beginning');
    expect(root.querySelector('rw-button')).toBeNull();
    fixture.componentRef.setInput('previewText', true);
    fixture.detectChanges();
    const button = root.querySelector('rw-button');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.textContent).not.toContain('Beginning');
    expect(root.querySelector('del').textContent).toBe('yesterday');
    expect(root.querySelector('ins').textContent).toBe('today');
    const versions = root.querySelectorAll('.description.version');
    expect(versions).toHaveLength(2);
    expect(versions[0].textContent).not.toContain('today');
    expect(versions[1].textContent).not.toContain('yesterday');
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(root.textContent).toContain('Beginning');
    button.click();
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Beginning');
    button.click();
    fixture.detectChanges();
    fixture.componentRef.setInput('value', event('description', '', lead));
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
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
