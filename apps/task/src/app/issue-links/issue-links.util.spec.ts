import {
  collectLinkedIssueKeys,
  isIssueKeyInAnyLinkBucket,
  issueToIssueLink,
} from './issue-links.util';

describe('issue-links.util', () => {
  describe('isIssueKeyInAnyLinkBucket', () => {
    it('returns true when key appears in any bucket', () => {
      expect(
        isIssueKeyInAnyLinkBucket('FOO-1', {
          parent: [issueToIssueLink({ id: 'FOO-1', key: 'FOO-1' })],
          prev_issue: [],
          next_issue: [],
          related: [],
        }),
      ).toBe(true);
      expect(
        isIssueKeyInAnyLinkBucket('FOO-1', {
          parent: [],
          prev_issue: [issueToIssueLink({ id: 'FOO-1', key: 'FOO-1' })],
          next_issue: [],
          related: [],
        }),
      ).toBe(true);
      expect(
        isIssueKeyInAnyLinkBucket('FOO-1', {
          parent: [],
          prev_issue: [],
          next_issue: [issueToIssueLink({ id: 'FOO-1', key: 'FOO-1' })],
          related: [],
        }),
      ).toBe(true);
      expect(
        isIssueKeyInAnyLinkBucket('FOO-1', {
          parent: [],
          prev_issue: [],
          next_issue: [],
          related: [issueToIssueLink({ id: 'FOO-1', key: 'FOO-1' })],
        }),
      ).toBe(true);
    });

    it('returns false when key is absent', () => {
      expect(
        isIssueKeyInAnyLinkBucket('FOO-2', {
          parent: [issueToIssueLink({ id: 'FOO-1', key: 'FOO-1' })],
          prev_issue: [],
          next_issue: [],
          related: [],
        }),
      ).toBe(false);
    });
  });

  describe('collectLinkedIssueKeys', () => {
    it('collects unique keys from all buckets', () => {
      expect(
        collectLinkedIssueKeys({
          parent: [issueToIssueLink({ id: 'A', key: 'A' })],
          prev_issue: [issueToIssueLink({ id: 'B', key: 'B' })],
          next_issue: [issueToIssueLink({ id: 'A', key: 'A' })],
          related: [issueToIssueLink({ id: 'C', key: 'C' })],
        }).sort(),
      ).toEqual(['A', 'B', 'C']);
    });
  });
});
