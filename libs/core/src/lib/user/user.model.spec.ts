import { UserStatic } from './user.model';

describe('user directory search', () => {
  it('compares partial profiles and initials without assuming every field is present', () => {
    const rows = [
      { username: 'anton' },
      { full_name: ' Анна   Петрова ' },
      { full_name: 'Антон Сидоров' },
      { username: 'anna' },
      {},
    ];
    expect(UserStatic.getShortFullname(rows[1])).toBe('АП');
    expect(UserStatic.filterAndSort(rows, 'АН').length).toBe(2);
    expect(UserStatic.filterAndSort(rows, 'an').map((u) => u.username)).toEqual(
      ['anna', 'anton'],
    );
    expect(UserStatic.filterAndSort(rows, 'АП')).toEqual([rows[1]]);
  });
});
