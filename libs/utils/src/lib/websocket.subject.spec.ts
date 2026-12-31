import { RxWebsocketSubject } from './websocket.subject';

class Socket {
  static readonly OPEN = 1;
  static connections: Socket[] = [];
  readyState = 0;
  onopen?: () => void;
  onmessage?: (m: { data: string }) => void;
  onerror?: () => void;
  onclose?: () => void;
  send = jest.fn();
  close = jest.fn(() => {
    this.readyState = 3;
  });
  constructor() {
    Socket.connections.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(data: string) {
    this.onmessage?.({ data });
  }
}

describe('live websocket lifecycle', () => {
  const native = globalThis.WebSocket;
  let subject: RxWebsocketSubject<{ command: string }, { type: string }>;
  let statuses: boolean[];
  const last = () => Socket.connections.at(-1);

  beforeEach(() => {
    jest.useFakeTimers();
    Socket.connections = [];
    Object.assign(globalThis, { WebSocket: Socket });
    subject = new RxWebsocketSubject('ws://localhost/ws', 100);
    statuses = [];
    subject.connectionStatus.subscribe((s) => {
      if (s != null) statuses.push(s);
    });
  });

  afterEach(() => {
    subject.complete();
    Object.assign(globalThis, { WebSocket: native });
    jest.useRealTimers();
  });

  it('only reports a real handshake, drops obsolete commands and keeps valid frames in a batch', () => {
    expect(statuses).toEqual([]);
    subject.send({ command: 'old' });
    const first = last();
    first.open();
    const events: string[] = [];
    subject.subscribe((m) => events.push(m.type));
    first.receive('{"type":"pong"}\r\n{bad}\n{"type":"issue"}\n\n');
    first.receive('[{"type":"container"},{"type":"user"}]');
    expect(events).toEqual(['pong', 'issue', 'container', 'user']);
    expect(statuses).toEqual([true]);
    expect(first.send.mock.calls.map(([value]) => value)).toEqual([
      '{"command":"ping"}',
    ]);
    subject.send({ command: 'view' });
    expect(first.send).toHaveBeenLastCalledWith('{"command":"view"}');
  });

  it('survives multiple failed handshakes and ignores a late close from an old socket', () => {
    last().open();
    const close = last().onclose;
    last().onerror();
    close();
    jest.advanceTimersByTime(100);
    expect(Socket.connections).toHaveLength(2);
    last().onclose();
    jest.advanceTimersByTime(200);
    expect(Socket.connections).toHaveLength(3);
    last().open();
    close();
    expect(statuses).toEqual([true, false, true]);
    jest.advanceTimersByTime(500);
    expect(Socket.connections).toHaveLength(3);
  });

  it('replaces a hanging handshake and a connection that stopped answering ping', () => {
    const first = last();
    jest.advanceTimersByTime(subject.connectionTimeout + 100);
    expect(first.close).toHaveBeenCalledTimes(1);
    const second = last();
    second.open();
    second.receive('{"type":"pong"}');
    jest.advanceTimersByTime(subject.timeout.timeout_interval_ping);
    expect(second.send).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(subject.timeout.timeout_wait_pong + 100);
    expect(second.close).toHaveBeenCalledTimes(1);
    expect(Socket.connections).toHaveLength(3);
  });

  it('stays offline, resumes once, and removes listeners and timers on disposal', () => {
    last().open();
    window.dispatchEvent(new Event('offline'));
    jest.advanceTimersByTime(60000);
    expect(Socket.connections).toHaveLength(1);
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));
    expect(statuses).toEqual([true, false]);
    expect(Socket.connections).toHaveLength(2);
    last().open();
    expect(statuses).toEqual([true, false, true]);
    subject.complete();
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    jest.advanceTimersByTime(60000);
    expect(last().close).toHaveBeenCalledTimes(1);
    expect(Socket.connections).toHaveLength(2);
    expect(jest.getTimerCount()).toBe(0);
  });
});
