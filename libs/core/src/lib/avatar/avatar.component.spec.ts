import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { User } from '../user/user.model';
import { RwUserService } from '../user/user.service';
import { AvatarComponent } from './avatar.component';

describe('AvatarComponent', () => {
  let component: AvatarComponent;
  let fixture: ComponentFixture<AvatarComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [AvatarComponent],
      declarations: [],
      providers: [
        {
          provide: RwUserService,
          useValue: {
            getUser: (id: string) =>
              id === 'a'
                ? { id: 'a', full_name: 'Антон Петров', username: 'a.petrov' }
                : null,
            getUserByUsername: (name: string) =>
              name === 'a.petrov'
                ? { id: 'a', full_name: 'Антон Петров' }
                : null,
            getIsOnline: (id: string) => id === 'a',
            getAvatar: () => '',
            userList: new BehaviorSubject<User[]>([]),
            onlineMap: new BehaviorSubject<Map<string, boolean>>(new Map()),
          },
        },
      ],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(AvatarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('uses the profile for partial inputs without modifying the caller', () => {
    const user = Object.freeze({ username: 'a.petrov' });
    fixture.componentRef.setInput('user', user);
    fixture.detectChanges();
    expect(component.name).toBe('Антон Петров (a.petrov)');
    expect(component.displayInitials).toBe('АП');
    expect(component.online).toBe(true);
    expect(user).toEqual({ username: 'a.petrov' });
    const color = component.background;
    fixture.componentRef.setInput('user', null);
    fixture.componentRef.setInput('userId', 'a');
    fixture.detectChanges();
    expect(component.background).toBe(color);
    expect(component.background).toMatch(/^#[0-9a-f]{6}$/);
    expect(
      fixture.nativeElement
        .querySelector('[role=img]')
        .getAttribute('aria-label'),
    ).toBe(component.name);
  });

  it('respects explicit colors, preview values and photo changes', () => {
    fixture.componentRef.setInput('user', {
      id: 'a',
      initials_color: '#fff',
      initials_text: 'A',
    });
    fixture.componentRef.setInput('forceInitials', true);
    fixture.detectChanges();
    expect(component.textColor).toBe('#000');
    expect(component.displayInitials).toBe('A');
    fixture.componentRef.setInput('previewText', 'В');
    fixture.componentRef.setInput('previewColor', '#000');
    fixture.detectChanges();
    expect(component.displayInitials).toBe('В');
    expect(component.textColor).toBe('#fff');
    fixture.componentRef.setInput('imageUrl', 'blob:local-preview');
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('img');
    expect(image.alt).toBe('Антон Петров (a.petrov)');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.initials-text').textContent,
    ).toContain('В');
    fixture.componentRef.setInput('imageUrl', 'blob:next-preview');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img').src).toBe(
      'blob:next-preview',
    );
  });

  it('does not reuse another user’s initials after a change of context', () => {
    fixture.componentRef.setInput('user', { full_name: 'Анна Павлова' });
    fixture.detectChanges();
    expect(component.displayInitials).toBe('АП');
    fixture.componentRef.setInput('user', { username: 'v.sokolov' });
    fixture.detectChanges();
    expect(component.displayInitials).toBe('VS');
    expect(component.name).toBe('v.sokolov');
    fixture.componentRef.setInput('user', null);
    fixture.componentRef.setInput('color', '#eeeeee');
    fixture.componentRef.setInput('initials', '⌛');
    fixture.detectChanges();
    expect(component.displayInitials).toBe('⌛');
    expect(component.textColor).toBe('#000');
  });

  it('opens the file picker via the keyboard when editable', () => {
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const pick = jest.fn();
    component.editClick.subscribe(pick);
    const button = fixture.nativeElement.querySelector('rw-button');
    for (const key of ['Enter', ' '])
      button.dispatchEvent(new KeyboardEvent('keydown', { key }));
    expect(pick).toHaveBeenCalledTimes(2);
  });
});
