const CHANNEL_NAME = 'lookout-lock';
const SETTLE_MS = 100;

interface LockMessage {
  type: 'acquire' | 'release' | 'acquire-denied';
  id: string;
  time: number;
  senderId?: string;
}

interface PendingLock {
  resolve: () => void;
  reject: (err: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
  settled: boolean;
}

interface WebLocksApi {
  request(
    name: string,
    options: { signal?: AbortSignal },
    callback: () => Promise<void>,
  ): Promise<void>;
}

function randomId(): string {
  const cryptoApi = globalThis.crypto as
    { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }
  return `lock-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Lock manager per la coordinazione multi-tab.
 *
 * In un browser moderno usa la Web Locks API (`navigator.locks`), che offre
 * esclusione reale. Il fallback `BroadcastChannel` negozia con un breve
 * "settle window": se un'altra tab detiene il lock risponde `acquire-denied`
 * e l'acquisizione viene rifiutata, non concessa in silenzio.
 */
export class LockManager {
  private channel: BroadcastChannel | null = null;

  private pending: Map<string, PendingLock> = new Map();

  private currentLock: string | null = null;

  private readonly instanceId = randomId();

  private webLockReleases: Map<string, () => void> = new Map();

  private webLockControllers: Map<string, AbortController> = new Map();

  constructor(name = CHANNEL_NAME) {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(name);
      this.channel.onmessage = (event: MessageEvent<LockMessage>) => {
        this.handleMessage(event.data);
      };
    }
  }

  private handleMessage(message: LockMessage | undefined): void {
    if (!message) {
      return;
    }
    const { type, id, senderId } = message;

    if (type === 'acquire') {
      if (this.currentLock === id) {
        this.channel?.postMessage({
          type: 'acquire-denied',
          id,
          time: Date.now(),
          senderId: this.instanceId,
        });
        return;
      }
      const local = this.pending.get(id);
      if (local) {
        // Due tab stanno acquisendo lo stesso lock: vince l'instanceId minore.
        if (senderId && senderId < this.instanceId) {
          this.settlePending(id, false, new Error(`Project ${id} is locked`));
          return;
        }
        this.channel?.postMessage({
          type: 'acquire-denied',
          id,
          time: Date.now(),
          senderId: this.instanceId,
        });
      }
      return;
    }

    if (type === 'acquire-denied') {
      this.settlePending(
        id,
        false,
        new Error(`Project ${id} is locked by another tab`),
      );
      return;
    }

    if (type === 'release') {
      // Un'altra tab ha rilasciato: chi attende può procedere.
      this.settlePending(id, true);
    }
  }

  private settlePending(id: string, granted: boolean, error?: Error): void {
    const entry = this.pending.get(id);
    if (!entry || entry.settled) {
      return;
    }
    entry.settled = true;
    if (entry.timer) {
      clearTimeout(entry.timer);
    }
    this.pending.delete(id);
    if (granted) {
      this.currentLock = id;
      entry.resolve();
    } else {
      entry.reject(error ?? new Error(`Project ${id} is locked`));
    }
  }

  private getWebLocks(): WebLocksApi | null {
    const locks = (globalThis.navigator as { locks?: WebLocksApi } | undefined)
      ?.locks;
    return locks && typeof locks.request === 'function' ? locks : null;
  }

  private acquireViaWebLocks(
    locks: WebLocksApi,
    id: string,
    timeoutMs: number,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const controller = new AbortController();
      this.webLockControllers.set(id, controller);
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        controller.abort();
        this.webLockControllers.delete(id);
        reject(new Error(`Timeout acquiring lock for project ${id}`));
      }, timeoutMs);

      locks
        .request(`lookout-lock-${id}`, { signal: controller.signal }, () => {
          if (settled) {
            return Promise.resolve();
          }
          settled = true;
          clearTimeout(timer);
          this.webLockControllers.delete(id);
          this.currentLock = id;
          resolve();
          return new Promise<void>(release => {
            this.webLockReleases.set(id, release);
          });
        })
        .catch((error: unknown) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          this.webLockControllers.delete(id);
          reject(error instanceof Error ? error : new Error(String(error)));
        });
    });
  }

  /**
   * Acquisisce il lock per l'identificatore dato.
   * Rifiuta se un'altra tab lo detiene o se scade `timeoutMs`.
   */
  async acquire(id: string, timeoutMs = 5000): Promise<void> {
    if (this.currentLock === id) {
      return;
    }

    const locks = this.getWebLocks();
    if (locks) {
      await this.acquireViaWebLocks(locks, id, timeoutMs);
      return;
    }

    if (!this.channel) {
      // Nessun BroadcastChannel: single-tab, nessuna contesa possibile.
      this.currentLock = id;
      return;
    }

    const settleMs = Math.min(SETTLE_MS, timeoutMs);
    await new Promise<void>((resolve, reject) => {
      const entry: PendingLock = { resolve, reject, settled: false };
      entry.timer = setTimeout(() => {
        this.settlePending(id, true);
      }, settleMs);
      this.pending.set(id, entry);
      this.channel?.postMessage({
        type: 'acquire',
        id,
        time: Date.now(),
        senderId: this.instanceId,
      });
    });
  }

  /**
   * Rilascia il lock per l'identificatore dato.
   */
  release(id: string): void {
    const releaseWebLock = this.webLockReleases.get(id);
    if (releaseWebLock) {
      this.webLockReleases.delete(id);
      this.webLockControllers.delete(id);
      if (this.currentLock === id) {
        this.currentLock = null;
      }
      releaseWebLock();
      return;
    }

    if (this.channel) {
      this.channel.postMessage({ type: 'release', id, time: Date.now() });
    }
    if (this.currentLock === id) {
      this.currentLock = null;
    }
  }

  /**
   * Verifica se attualmente deteniamo il lock per l'id.
   */
  isLocked(id: string): boolean {
    return this.currentLock === id;
  }
}

export const lockManager = new LockManager();
