import { inject } from '@angular/core';
import {
  CanActivateFn,
  PRIMARY_OUTLET,
  Router,
  UrlSegment,
} from '@angular/router';

/** Keep a task opened in the secondary outlet when following a legacy bookmark. */
export const openTimeline: CanActivateFn = (_, state) => {
  const url = inject(Router).parseUrl(state.url);
  url.root.children[PRIMARY_OUTLET].segments = [new UrlSegment('timeline', {})];
  delete url.queryParams['container_key'];
  return url;
};
