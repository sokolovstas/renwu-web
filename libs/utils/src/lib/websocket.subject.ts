import { BehaviorSubject, Subject } from 'rxjs';

type Timer = ReturnType<typeof setTimeout>;

// A reconnect starts a new session. Consumers replay their current view or
// chat destinations on open, so stale commands are never queued between views.
export class RxWebsocketSubject<IN, OUT> extends Subject<OUT> {
  readonly connectionStatus = new BehaviorSubject<boolean | null>(null);
  readonly timeout = { timeout_interval_ping: 10000, timeout_wait_pong: 20000 };
  readonly connectionTimeout = 10000;

  private socket?: WebSocket;
  private retryTimer?: Timer;
  private watchdog?: Timer;
  private attempts = 0;
  private offline = navigator.onLine === false;
  private disposed = false;

  constructor(
    private readonly url: string,
    private readonly reconnectInterval = 1000,
    private readonly reconnectAttempts = Infinity,
    private readonly deserializer?: (event: MessageEvent) => OUT[],
    private readonly serializer?: (data: IN) => string,
  ) {
    super();
    window.addEventListener('offline', this.onOffline);
    window.addEventListener('online', this.onOnline);
    if (this.offline) this.connectionStatus.next(false);
    else this.connect();
  }

  private readonly onOffline = () => {
    this.offline = true;
    this.disconnect();
  };

  private readonly onOnline = () => {
    this.offline = false;
    this.connect();
  };

  private connect(): void {
    if (this.disposed || this.offline || this.socket) return;
    clearTimeout(this.retryTimer);
    try {
      this.socket = new WebSocket(this.url);
    } catch {
      this.disconnect();
      return;
    }
    const socket = this.socket;
    const lost = () => {
      if (this.socket === socket) this.disconnect();
    };
    this.watchdog = setTimeout(lost, this.connectionTimeout);
    socket.onerror = socket.onclose = lost;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempts = 0;
      this.ping();
      if (this.socket === socket) this.connectionStatus.next(true);
    };
    socket.onmessage = (event: MessageEvent<string>) => {
      if (this.socket !== socket) return;
      const events = (this.deserializer ?? this.defaultDeserializer)(event);
      for (const value of events) {
        if (this.socket !== socket) return;
        if ((value as { type?: string })?.type === 'pong') {
          clearTimeout(this.watchdog);
          this.watchdog = setTimeout(
            () => this.ping(),
            this.timeout.timeout_interval_ping,
          );
        }
        this.next(value);
      }
    };
  }

  private disconnect(): void {
    clearTimeout(this.watchdog);
    clearTimeout(this.retryTimer);
    const socket = this.socket;
    this.socket = undefined;
    socket?.close();
    if (this.disposed) return;
    if (this.connectionStatus.value !== false)
      this.connectionStatus.next(false);
    if (
      this.offline ||
      this.disposed ||
      this.attempts >= this.reconnectAttempts
    )
      return;
    const delay = Math.min(
      30000,
      this.reconnectInterval * 2 ** this.attempts++,
    );
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private ping(): void {
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(
      () => this.disconnect(),
      this.timeout.timeout_wait_pong,
    );
    this.send({ command: 'ping' } as IN);
  }

  // The Go gateway batches newline-delimited JSON in one text frame. Decode
  // lines separately so a malformed entry cannot swallow its neighbours.
  private defaultDeserializer(event: MessageEvent<string>): OUT[] {
    const result: OUT[] = [];
    if (typeof event.data !== 'string') return result;
    for (const line of event.data.split('\n')) {
      if (!line.trim()) continue;
      try {
        const payload: unknown = JSON.parse(line);
        for (const item of Array.isArray(payload) ? payload : [payload]) {
          if (item && typeof item === 'object') result.push(item as OUT);
        }
      } catch {
        continue;
      }
    }
    return result;
  }

  send(data: IN): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    const encoded = this.serializer
      ? this.serializer(data)
      : JSON.stringify(data);
    try {
      this.socket.send(encoded);
    } catch {
      this.disconnect();
    }
  }

  private dispose(): void {
    this.disposed = true;
    window.removeEventListener('offline', this.onOffline);
    window.removeEventListener('online', this.onOnline);
    this.disconnect();
    this.connectionStatus.complete();
  }

  override complete(): void {
    this.dispose();
    super.complete();
  }

  override unsubscribe(): void {
    this.dispose();
    super.unsubscribe();
  }
}
