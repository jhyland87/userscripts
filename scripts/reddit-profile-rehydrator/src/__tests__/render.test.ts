import { describe, expect, it } from 'vitest';
import type { ArchivedComment, ArchivedPost } from '../archive';
import type { PostImage } from '../media';
import { renderBody, renderItem } from '../render';

const NOW = 1_700_000_000_000;

const post = (over: Partial<ArchivedPost> = {}): ArchivedPost => ({
  kind: 'post',
  fullname: 't3_abc',
  author: 'bob',
  subreddit: 'pics',
  createdUtc: 1_700_000_000 - 2 * 86_400,
  permalink: '/r/pics/comments/abc/hello/',
  score: 1234,
  title: 'Hello &amp; welcome',
  selftext: '',
  url: '',
  domain: '',
  numComments: 7,
  over18: false,
  expectsMedia: false,
  images: [],
  ...over,
});

const comment = (over: Partial<ArchivedComment> = {}): ArchivedComment => ({
  kind: 'comment',
  fullname: 't1_xyz',
  author: 'bob',
  subreddit: 'pics',
  createdUtc: 1_700_000_000 - 3600,
  permalink: '/r/pics/comments/abc/hello/xyz/',
  score: 3,
  body: 'Nice one',
  ...over,
});

const images = (n: number): PostImage[] =>
  Array.from({ length: n }, (_, i) => ({
    probeUrl: `https://x.example/${i}-s.jpg`,
    url: `https://x.example/${i}.jpg`,
  }));

const render = (item: ArchivedPost | ArchivedComment, liveImages: PostImage[] = []): HTMLElement =>
  renderItem({ item, service: 'PullPush', liveImages }, NOW);

describe('renderItem', () => {
  it('marks the root and decodes the title', () => {
    const root = render(post());
    expect(root.tagName).toBe('ARTICLE');
    expect(root.getAttribute('data-rpr')).toBe('item');
    expect(root.getAttribute('data-rpr-id')).toBe('t3_abc');
    const title = root.querySelector<HTMLAnchorElement>('a.rpr-title');
    expect(title?.textContent).toBe('Hello & welcome');
    expect(title?.getAttribute('href')).toBe('/r/pics/comments/abc/hello/');
    expect(root.querySelector('.rpr-subreddit')?.textContent).toBe('r/pics');
    expect(root.querySelector('time')?.textContent).toBe('2 days ago');
    expect(root.querySelector('.rpr-badge')?.getAttribute('title')).toContain('PullPush');
    expect(root.textContent).toContain('1.2K');
  });

  it('inserts hostile titles and bodies as text', () => {
    const root = render(
      post({
        title: '<script>alert(1)</script><img src=x>',
        selftext: '<b>bold</b> <script>x()</script>',
        flair: '<i>f</i>',
      }),
    );
    expect(root.querySelector('script, img, b, i')).toBeNull();
    expect(root.querySelector('.rpr-title')?.textContent).toBe(
      '<script>alert(1)</script><img src=x>',
    );
    expect(root.querySelector('.rpr-body')?.textContent).toBe('<b>bold</b> <script>x()</script>');
  });

  it('renders a text post body', () => {
    const root = render(post({ selftext: 'one\n\ntwo' }));
    expect(root.querySelectorAll('.rpr-body p')).toHaveLength(2);
  });

  it.each(['[deleted]', '[removed]'])('hides a %s body', (selftext) => {
    expect(render(post({ selftext })).querySelector('.rpr-body')).toBeNull();
  });

  it('renders an outbound link for a link post', () => {
    const root = render(post({ url: 'https://example.com/a', domain: 'example.com' }));
    const anchor = root.querySelector<HTMLAnchorElement>('a.rpr-outbound');
    expect(anchor?.textContent).toBe('example.com');
    expect(anchor?.getAttribute('target')).toBe('_blank');
    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('shows no outbound link for a self link', () => {
    const root = render(post({ url: 'https://www.reddit.com/r/pics/comments/abc/hello/' }));
    expect(root.querySelector('.rpr-outbound')).toBeNull();
  });

  it('renders a video', () => {
    const root = render(post({ videoUrl: 'https://v.redd.it/x.mp4' }));
    expect(root.querySelector('video')?.getAttribute('src')).toBe('https://v.redd.it/x.mp4');
  });

  it('renders one live image without gallery controls', () => {
    const root = render(post({ expectsMedia: true, images: images(1) }), images(1));
    expect(root.querySelector('img')?.getAttribute('src')).toBe('https://x.example/0.jpg');
    expect(root.querySelector('img')?.getAttribute('alt')).toBe('Hello & welcome');
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('.rpr-notice')).toBeNull();
  });

  it('cycles a gallery with wrap-around', () => {
    const root = render(post({ expectsMedia: true, images: images(3) }), images(3));
    const img = root.querySelector('img');
    const counter = root.querySelector('.rpr-gallery-count');
    const next = root.querySelector<HTMLButtonElement>('.rpr-gallery-next');
    const previous = root.querySelector<HTMLButtonElement>('.rpr-gallery-previous');
    expect(counter?.textContent).toBe('1/3');

    const steps: Array<[HTMLButtonElement | null, string, string]> = [
      [next, 'https://x.example/1.jpg', '2/3'],
      [next, 'https://x.example/2.jpg', '3/3'],
      [next, 'https://x.example/0.jpg', '1/3'],
      [previous, 'https://x.example/2.jpg', '3/3'],
      [previous, 'https://x.example/1.jpg', '2/3'],
    ];
    for (const [button, src, count] of steps) {
      button?.click();
      expect(img?.getAttribute('src')).toBe(src);
      expect(counter?.textContent).toBe(count);
    }
  });

  it('shows the notice when expected images are gone', () => {
    const root = render(post({ expectsMedia: true }));
    expect(root.querySelector('.rpr-notice')?.textContent).toBe(
      'The images are no longer available.',
    );
    expect(root.querySelector('img')).toBeNull();
  });

  it('renders tags for a removed NSFW post', () => {
    const root = render(post({ over18: true, flair: 'Hot', removedBy: 'moderator' }));
    expect([...root.querySelectorAll('.rpr-tag')].map((tag) => tag.textContent)).toEqual([
      'NSFW',
      'Hot',
      'Removed by moderator',
    ]);
  });

  it.each([
    ['automod_filtered', 'Removed by AutoModerator'],
    ['deleted', 'Deleted by author'],
    ['mystery', 'Removed'],
  ])('labels removal %s', (removedBy, label) => {
    expect(render(post({ removedBy })).querySelector('.rpr-removed')?.textContent).toBe(label);
  });

  it('omits tags when there are none', () => {
    expect(render(post()).querySelector('.rpr-tags')).toBeNull();
  });

  it('renders a comment', () => {
    const root = render(comment({ linkTitle: 'The &amp; thread' }));
    expect(root.getAttribute('data-rpr-id')).toBe('t1_xyz');
    expect(root.classList.contains('rpr-comment')).toBe(true);
    expect(root.querySelector('.rpr-byline')?.textContent).toBe('bob commented');
    expect(root.querySelector('.rpr-thread')?.textContent).toBe('The & thread');
    expect(root.querySelector('time')?.textContent).toBe('1 hr. ago');
    const hrefs = [...root.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/r/pics/comments/abc/hello/xyz/?context=3');
    expect(root.textContent).toContain('View in thread');
    expect(root.querySelector('.rpr-body')?.textContent).toBe('Nice one');
  });

  it('omits the thread title when unknown', () => {
    expect(render(comment()).querySelector('.rpr-thread')).toBeNull();
  });
});

describe('renderBody', () => {
  it('splits paragraphs and drops blank ones', () => {
    const body = renderBody('a\n\n\n\n  b  \n\n', 'cls');
    expect(body.className).toBe('cls');
    expect([...body.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['a', 'b']);
  });

  it('renders links, external ones in a new tab', () => {
    const body = renderBody(
      'see [x](https://a.example/p) and [home](/r/pics/) &amp; https://b.example.',
      'c',
    );
    const anchors = [...body.querySelectorAll('a')];
    expect(anchors.map((a) => a.getAttribute('href'))).toEqual([
      'https://a.example/p',
      '/r/pics/',
      'https://b.example',
    ]);
    expect(anchors[0]?.getAttribute('target')).toBe('_blank');
    expect(anchors[1]?.getAttribute('target')).toBeNull();
    expect(body.textContent).toContain('& https://b.example.');
  });

  it('does not link javascript: URLs', () => {
    const body = renderBody('[x](javascript:alert(1))', 'c');
    expect(body.querySelector('a')).toBeNull();
  });

  it('renders nothing for empty text', () => {
    expect(renderBody('', 'c').children).toHaveLength(0);
  });
});

describe('renderItem community link', () => {
  it('labels a profile post u/name and links to the profile', () => {
    const element = renderItem({
      item: {
        kind: 'post',
        fullname: 't3_abc',
        author: 'someone',
        subreddit: 'u_someone',
        createdUtc: 1_700_000_000,
        permalink: '/user/someone/comments/abc/hi/',
        score: 1,
        title: 'Hi',
        selftext: '',
        url: '',
        domain: '',
        numComments: 0,
        over18: false,
        expectsMedia: false,
        images: [],
      },
      service: 'Arctic Shift',
      liveImages: [],
    });
    const community = element.querySelector('.rpr-subreddit');
    expect(community?.textContent).toBe('u/someone');
    expect(community?.getAttribute('href')).toBe('/user/someone/');
  });
});
