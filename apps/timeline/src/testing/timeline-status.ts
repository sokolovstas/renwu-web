import type { Status } from '@renwu/core';

export const timelineStatus: Status = {
  id: 'open',
  label: 'Open',
  color: '#112233',
  symbol: '',
  sort: 1,
  default: true,
  in_progress: false,
  closed: false,
  completed: false,
  log_time: true,
  account_time: true,
  rebot: false,
};
