import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { openTimeline } from './timeline.guard';

@Component({ template: '' })
class View {}

describe('Legacy timeline URL', () => {
  it('keeps the filter, secondary outlet and fragment when switching apps', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'task',
            children: [
              {
                path: 'timeline',
                pathMatch: 'full',
                canActivate: [openTimeline],
                children: [],
              },
            ],
          },
          { path: 'timeline', component: View },
          { path: 'task/:key', outlet: 'section', component: View },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(
      '/task/timeline(section:task/FOO-4)?query_hash=abc&container_key=FOO&custom=1#start',
    );
    expect(router.url).toBe(
      '/timeline(section:task/FOO-4)?query_hash=abc&custom=1#start',
    );
  });
});
