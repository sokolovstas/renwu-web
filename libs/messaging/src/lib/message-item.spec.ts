import { Message } from './data/messages.model';
import { pulseFromMessage } from './message-item';

describe('pulseFromMessage', () => {
  it.each([
    '',
    '{}',
    '[]',
    'null',
    '[null]',
    'not valid JSON',
    '[{"field_name":"title"}]',
  ])('ignores incomplete event data %s', (payload) => {
    expect(pulseFromMessage({ payload } as Message)).toBeUndefined();
  });
  it('keeps the task link and falls back to the message author outside the user directory', () => {
    const change = {
      field_name: 'title',
      id: 'i',
      title: 'Updated',
      key: 'A-22',
      new_value: 'Updated',
      old_value: 'Before',
    };
    const message = {
      payload: JSON.stringify([change]),
      createTime: '2026-04-01T09:00:00Z',
      author: { id: 'user', name: 'Demo' },
    } as Message;
    expect(pulseFromMessage(message)).toMatchObject({
      fields_changes: [change],
      source: { id: 'i', key: 'A-22', title: 'Updated' },
      source_id: 'i',
      author: { id: 'user', full_name: 'Demo' },
    });
    expect(
      pulseFromMessage(message, { id: 'user', full_name: 'Directory' }).author
        .full_name,
    ).toBe('Directory');
  });
});
