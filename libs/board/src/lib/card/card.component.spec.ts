import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Issue } from '@renwu/core';
import { CardComponent } from './card.component';

describe('CardComponent', () => {
  let component: CardComponent;
  let fixture: ComponentFixture<CardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CardComponent);
    component = fixture.componentInstance;
    component.issue = {
      id: '1',
      key: 'T-1',
      title: 'Video',
      estimated_time: 3600,
    } as Issue;
    component.type = 'default';
    fixture.detectChanges();
  });

  function render(type: string): HTMLElement {
    fixture.componentRef.setInput('type', type);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it.each(['list', 'table', 'stripe'])('shows key and title in %s', (type) => {
    const card = render(type);
    expect(card.querySelector('.key')?.textContent).toBe('T-1');
    expect(card.querySelector('.summary')?.textContent).toBe('Video');
  });

  it('shows the key only in the tinted key block', () => {
    expect(render('bar-key').textContent.trim()).toBe('T-1');
  });

  it.each(['bar-color', 'bar-estimate'])(
    'keeps the %s label accessible without printing a key',
    (type) => {
      const card = render(type);
      expect(card.textContent.trim()).toBe('');
      expect(
        card.querySelector('[role="img"]')?.getAttribute('aria-label'),
      ).toContain('T-1 Video');
    },
  );

  it.each([
    [9, ''],
    [9.5, '9.5d'],
    [105, '105d'],
  ])('labels only bars longer than nine working days (%s)', (days, text) => {
    fixture.componentRef.setInput('issue', {
      ...component.issue,
      estimated_time: days * 8 * 3600,
    });
    expect(render('bar-estimate').textContent.trim()).toBe(text);
  });

  it('renders the ordinary card inside a popover', () => {
    fixture.componentRef.setInput('asPopover', true);
    const card = render('card');
    expect(card.classList.contains('as-popover')).toBe(true);
    expect(card.querySelector('.rw-title')?.textContent).toBe('Video');
    expect(card.querySelector('.rw-id')?.textContent).toContain('T-1');
    expect(card.querySelector('.rw-id')?.textContent).toContain('0.125d');
  });
});
