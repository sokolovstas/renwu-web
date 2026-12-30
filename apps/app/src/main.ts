import { initFederation } from '@angular-architects/native-federation';
import { watchStartup } from './startup';
declare global {
  interface Window {
    global: Window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    require: any;
  }
}

window.global = window;

// Root-absolute against <base href> so deep links (/settings/jira) don't resolve
// host remoteEntry/shared bundles as /settings/remoteEntry.json (NF default is ./).
const deployUrl = document.baseURI;
const federation = initFederation(
  new URL('assets/federation.manifest.json', deployUrl).href,
  {
    deployUrl,
  },
).catch((err) => console.error(err));

void watchStartup(
  federation
    .then(() => import('./bootstrap'))
    .then((module) => module.shellReady),
);
