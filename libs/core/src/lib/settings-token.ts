import { InjectionToken } from '@angular/core';

export class RwCoreSettings {
  _root: string;
  production = false;
  envName = 'base';
  isDebug = false;
  siteLoginUrl: string;
  siteInviteUrl: string;
  siteBillingUrl: string;
  siteApiUrl: string;
  mediaUrl: string;
  /** Live gateway (`renwu.websocket`) for issue view + chat subscribe_chat. */
  wsServerUrl: string;
  rootApiUrl: string;
  publicApiUrl: string;
  messagesApiUrl: string;
  /**
   * Jira sync microservice REST base (`renwu.jira`).
   * Backend must expose routes under `/v1/*` behind Caddy `handle /api/jira/*`
   * with `uri strip_prefix /api/jira` (same pattern as core/messenger).
   */
  jiraApiUrl: string;
  aiApiUrl: string;
  documentsApiUrl: string;
  maxSizeAttachment = 200 * 1024 * 1024;

  constructor(hostname = globalThis.location?.hostname) {
    // Stage and production serve the same hashed assets. Never derive an
    // arbitrary API origin from a hostname supplied by the browser.
    this._root = hostname === 'dev.renwu.ru' ? 'dev.renwu.ru' : 'renwu.ru';
    this.updateURL();
  }

  set root(host: string) {
    this._root = host;
    this.updateURL();
  }

  private isLocalHost(): boolean {
    const h = this._root.toLowerCase();
    return (
      h.startsWith('localhost') ||
      h.startsWith('127.0.0.1') ||
      h.startsWith('[::1]')
    );
  }

  private loginNavigation?: Promise<void>;

  get pendingLogin(): Promise<void> | undefined {
    return this.loginNavigation;
  }

  // Core, Site, Messenger and the route guard share this settings instance.
  // Leave room to retry if the user cancels a navigation with unsaved work.
  redirectToLogin(
    location: Pick<Location, 'href' | 'replace'> = globalThis.location,
  ): void {
    if (!location || this.loginNavigation) return;
    const url = new URL(location.href);
    const login = new URL(this.siteLoginUrl, url);
    if (url.origin === login.origin && url.pathname === login.pathname) return;
    if (url.searchParams.has('renwu-token'))
      url.searchParams.delete('renwu-token');
    login.searchParams.set('redirect', url.href);
    location.replace(login.href);
    this.loginNavigation = new Promise<void>((resolve) => {
      setTimeout(() => {
        this.loginNavigation = undefined;
        resolve();
      }, 5000);
    });
  }

  updateURL() {
    const http = this.isLocalHost() ? 'http' : 'https';
    const ws = this.isLocalHost() ? 'ws' : 'wss';
    this.siteLoginUrl = `${http}://${this._root}/login`;
    this.siteInviteUrl = `${http}://${this._root}/accept-invite`;
    this.siteBillingUrl = `${http}://${this._root}/profile`;
    this.siteApiUrl = `${http}://${this._root}/api/v1`;
    this.mediaUrl = `${http}://${this._root}/api/core/media`;
    this.wsServerUrl = `${ws}://${this._root}/api/websocket/ws`;
    this.rootApiUrl = `${http}://${this._root}/api/core/v1`;
    this.publicApiUrl = `${http}://${this._root}/api/core/public/v1`;
    this.messagesApiUrl = `${http}://${this._root}/api/messenger/v1`;
    this.jiraApiUrl = `${http}://${this._root}/api/jira/v1`;
    this.aiApiUrl = `${http}://${this._root}/api/ai/v1`;
    this.documentsApiUrl = `${http}://${this._root}/api/documents/v1`;
  }
}

export const RW_CORE_SETTINGS = new InjectionToken<RwCoreSettings>(
  'RW_CORE_SETTINGS',
  { providedIn: 'root', factory: () => new RwCoreSettings() },
);
