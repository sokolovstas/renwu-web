import { normalizeCustomFields } from './custom-fields';

describe('external task links', () => {
  const url =
    'https://gitlab.example/org/group/project/-/merge_requests/42?view=changes#note_1';
  const single = (title: string, href = url) =>
    normalizeCustomFields(
      { mentioned_on: [{ title, url: href, relationship: 'mentioned on' }] },
      'P-1',
    )[0].links[0];

  it.each([': ', ' — ', ' - '])(
    'shortens only the matching MR prefix with %s',
    (separator) => {
      const title = 'Merge request - P-1' + separator + 'Deploy locally';
      expect(single(title)).toEqual({
        url,
        title,
        displayTitle: 'Deploy locally',
        source: 'org/group/project',
        mergeRequest: '42',
      });
    },
  );

  it('preserves other keys, similar keys and meaningful titles', () => {
    expect(single('Merge request - P-11: Build').displayTitle).toBe(
      'P-11: Build',
    );
    expect(single('P-1 upgrade').displayTitle).toBe('P-1 upgrade');
    expect(single('Merge request - P-1:').displayTitle).toBeTruthy();
    expect(
      single('Merge request - P-1: Build', 'https://docs.example/build'),
    ).toMatchObject({
      displayTitle: 'Merge request - P-1: Build',
      source: 'docs.example',
    });
  });

  it('keeps application and summary when the title is blank', () => {
    const [field] = normalizeCustomFields({
      docs: {
        url: 'https://example.test/',
        title: ' ',
        summary: 'Reference',
        application: 'Docs',
      },
    });
    expect(field.links[0]).toMatchObject({
      displayTitle: 'Reference',
      source: 'Docs',
    });
  });
});
