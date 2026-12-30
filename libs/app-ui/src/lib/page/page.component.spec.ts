import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent } from './page.component';

@Component({
  imports: [RwPageComponent],
  template:
    '<renwu-page title="Projects"><a action>New</a><p subtitle>Search</p><div>Body</div></renwu-page>',
})
class PageHost {}

describe('PageComponent', () => {
  let component: RwPageComponent;
  let fixture: ComponentFixture<RwPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RwPageComponent, TranslocoPipe, PageHost],
    }).compileComponents();

    fixture = TestBed.createComponent(RwPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps actions in the header and the body in a separate scroll area', () => {
    const host = TestBed.createComponent(PageHost);
    host.detectChanges();
    const el = host.nativeElement as HTMLElement;
    expect(el.querySelector('header h1')?.textContent.trim()).toEqual(
      'Projects',
    );
    expect(el.querySelectorAll('[action]')).toHaveLength(1);
    expect(el.querySelector('header [action]')?.textContent).toEqual('New');
    expect(el.querySelector('header [subtitle]')?.textContent).toEqual(
      'Search',
    );
    expect(el.querySelector('.rw-page-content')?.textContent.trim()).toEqual(
      'Body',
    );
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
