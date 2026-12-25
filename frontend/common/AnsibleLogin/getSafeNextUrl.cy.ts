import { getSafeNextUrl } from './getSafeNextUrl';

describe('getSafeNextUrl', () => {
  it('accepts addresses on this site', () => {
    const origin = window.location.origin;
    expect(getSafeNextUrl('/jobs/templates?page=2#top')).to.equal(
      `${origin}/jobs/templates?page=2#top`
    );
    expect(getSafeNextUrl(`${origin}/jobs`)).to.equal(`${origin}/jobs`);
  });

  it('ignores everything else', () => {
    for (const next of [
      null,
      '',
      '//evil.example.org',
      '/\\evil.example.org',
      '\\\\evil.example.org',
      '/\t/evil.example.org',
      'https://evil.example.org/',
      'https://',
      'javascript:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html,test',
    ]) {
      expect(getSafeNextUrl(next), JSON.stringify(next)).to.equal(undefined);
    }
  });
});
