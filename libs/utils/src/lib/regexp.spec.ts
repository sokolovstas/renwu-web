import { lettersWithEmoji } from './regexp';

describe('lettersWithEmoji', () => {
  it('keeps line breaks, flags and joined emoji intact', () => {
    expect(lettersWithEmoji('Я\n🇺🇳👩‍💻\r\nA')).toEqual([
      'Я',
      '\n',
      '🇺🇳',
      '👩‍💻',
      '\r',
      '\n',
      'A',
    ]);
  });
});
