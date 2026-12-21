import { el } from '@userscripts/lib/element';
import type { ArchivedComment, ArchivedItem, ArchivedPost } from './archive';
import type { PostImage } from './media';
import { OWN_ATTRIBUTE } from './page';
import { decodeEntities, formatAge, formatCount, tokenizeLinks } from './text';

/** An archived item that is ready to be shown. */
export interface PreparedItem {
  readonly item: ArchivedItem;
  /** Name of the archive it came from. */
  readonly service: string;
  /** The post's images that still load; empty for comments. */
  readonly liveImages: readonly PostImage[];
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const UPVOTE_PATH = 'M10 2.5 3 10h4v7.5h6V10h4L10 2.5Z';
const COMMENT_PATH = 'M10 2a8 8 0 0 0-6.9 12L2 18l4.2-1A8 8 0 1 0 10 2Z';

/** What Reddit calls each `removed_by_category` value. */
const REMOVAL_LABELS: Readonly<Record<string, string>> = {
  moderator: 'Removed by moderator',
  reddit: 'Removed by Reddit',
  automod_filtered: 'Removed by AutoModerator',
  deleted: 'Deleted by author',
  author: 'Deleted by author',
};

/**
 * Draw a 16px outline icon.
 * @param path - SVG path data on a 20×20 grid.
 * @returns The `<svg>` element.
 */
function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('rpr-icon');
  const shape = document.createElementNS(SVG_NS, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/**
 * Build a link that opens on Reddit like one of its own.
 * @param href - Site-relative or absolute URL.
 * @param className - Class to set.
 * @param children - Link content.
 * @returns The anchor.
 */
function link(href: string, className: string, ...children: Array<Node | string>): HTMLElement {
  const external = /^https?:\/\//.test(href);
  const attrs = external ? { href, target: '_blank', rel: 'noopener noreferrer' } : { href };
  return el('a', { className, attrs }, ...children);
}

/**
 * Render markdown source as paragraphs of text with working links. Other
 * markdown is shown as written.
 * @param markdown - A post's selftext or a comment's body.
 * @param className - Class for the container.
 * @returns The container.
 * @example
 * ```typescript
 * renderBody('Hi\n\nsee https://example.com', 'rpr-body'); // <div><p>Hi</p><p>see <a>…</a></p></div>
 * ```
 */
export function renderBody(markdown: string, className: string): HTMLElement {
  const paragraphs = decodeEntities(markdown)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '');
  return el(
    'div',
    { className },
    ...paragraphs.map((paragraph) =>
      el(
        'p',
        {},
        ...tokenizeLinks(paragraph).map((token) =>
          token.href === undefined ? token.text : link(token.href, 'rpr-link', token.text),
        ),
      ),
    ),
  );
}

/**
 * Link to where an item was posted: a subreddit, or a profile (`u_name` in the API).
 * @param subreddit - The item's `subreddit` field.
 * @returns The link, labelled `r/name` or `u/name`.
 */
function renderCommunity(subreddit: string): HTMLElement {
  if (!subreddit.startsWith('u_')) {
    return link(`/r/${subreddit}/`, 'rpr-subreddit', `r/${subreddit}`);
  }
  const username = subreddit.slice(2);
  return link(`/user/${username}/`, 'rpr-subreddit', `u/${username}`);
}

/**
 * Build the line above an item: subreddit, age, and where it was restored from.
 * @param item - The item.
 * @param service - Name of the archive it came from.
 * @param nowMs - Current time in ms.
 * @param extra - Nodes placed between the subreddit and the age.
 * @returns The line.
 */
function renderMeta(
  item: ArchivedItem,
  service: string,
  nowMs: number,
  ...extra: Array<Node | string>
): HTMLElement {
  const created = new Date(item.createdUtc * 1000);
  return el(
    'div',
    { className: 'rpr-meta' },
    renderCommunity(item.subreddit),
    ...extra,
    el('span', { className: 'rpr-dot', text: '•' }),
    el('time', {
      text: formatAge(item.createdUtc, nowMs),
      title: created.toLocaleString(),
      attrs: { datetime: created.toISOString() },
    }),
    el('span', {
      className: 'rpr-badge',
      text: 'Restored',
      title: `Not on this profile; restored from the ${service} archive`,
    }),
  );
}

/**
 * Build the row of score and comment-count pills under an item.
 * @param item - The item.
 * @returns The row.
 */
function renderActions(item: ArchivedItem): HTMLElement {
  const score = el(
    'span',
    { className: 'rpr-pill', title: 'Score when archived' },
    icon(UPVOTE_PATH),
    formatCount(item.score),
  );
  if (item.kind === 'comment') {
    return el(
      'div',
      { className: 'rpr-actions' },
      score,
      link(`${item.permalink}?context=3`, 'rpr-pill', 'View in thread'),
    );
  }
  const comments = link(
    item.permalink,
    'rpr-pill',
    icon(COMMENT_PATH),
    formatCount(item.numComments),
  );
  comments.title = 'Comments when archived';
  return el('div', { className: 'rpr-actions' }, score, comments);
}

/**
 * Build the image area of a post: one image, or a gallery with previous/next buttons.
 * @param images - The images that still load (at least one).
 * @param alt - Alternative text.
 * @returns The media element.
 */
function renderImages(images: readonly PostImage[], alt: string): HTMLElement {
  const image = el('img', {
    className: 'rpr-image',
    attrs: { src: images[0]?.url ?? '', alt, loading: 'lazy', referrerpolicy: 'no-referrer' },
  });
  const media = el('div', { className: 'rpr-media' }, image);
  if (images.length < 2) return media;

  let index = 0;
  const counter = el('span', { className: 'rpr-gallery-count', text: `1/${images.length}` });
  const show = (step: number): void => {
    index = (index + step + images.length) % images.length;
    image.setAttribute('src', images[index]?.url ?? '');
    counter.textContent = `${index + 1}/${images.length}`;
  };
  media.append(
    counter,
    el('button', {
      className: 'rpr-gallery-button rpr-gallery-previous',
      text: '‹',
      attrs: { type: 'button', 'aria-label': 'Previous image' },
      on: { click: () => show(-1) },
    }),
    el('button', {
      className: 'rpr-gallery-button rpr-gallery-next',
      text: '›',
      attrs: { type: 'button', 'aria-label': 'Next image' },
      on: { click: () => show(1) },
    }),
  );
  return media;
}

/**
 * Build what a post shows under its title: images, a video, a link, or its text.
 * @param post - The post.
 * @param liveImages - Its images that still load.
 * @returns The content nodes, in order.
 */
function renderPostContent(post: ArchivedPost, liveImages: readonly PostImage[]): HTMLElement[] {
  const content: HTMLElement[] = [];
  if (post.selftext && post.selftext !== '[deleted]' && post.selftext !== '[removed]') {
    content.push(renderBody(post.selftext, 'rpr-body rpr-clamped'));
  }
  if (liveImages.length > 0) {
    content.push(renderImages(liveImages, decodeEntities(post.title)));
    return content;
  }
  if (post.expectsMedia) {
    content.push(
      el('div', { className: 'rpr-notice', text: 'The images are no longer available.' }),
    );
    return content;
  }
  if (post.videoUrl) {
    const video = el('video', {
      className: 'rpr-image',
      attrs: { src: post.videoUrl, controls: '', preload: 'metadata' },
    });
    content.push(el('div', { className: 'rpr-media' }, video));
    return content;
  }
  if (/^https?:\/\//.test(post.url) && !post.url.includes(post.permalink)) {
    content.push(link(post.url, 'rpr-link rpr-outbound', post.domain || post.url));
  }
  return content;
}

/**
 * Build the feed entry for a post.
 * @param post - The post.
 * @param prepared - How it was prepared.
 * @param nowMs - Current time in ms.
 * @returns The entry's children.
 */
function renderPost(post: ArchivedPost, prepared: PreparedItem, nowMs: number): HTMLElement[] {
  const tags: HTMLElement[] = [];
  if (post.over18) tags.push(el('span', { className: 'rpr-tag rpr-nsfw', text: 'NSFW' }));
  if (post.flair) tags.push(el('span', { className: 'rpr-tag', text: decodeEntities(post.flair) }));
  if (post.removedBy) {
    const label = REMOVAL_LABELS[post.removedBy] ?? 'Removed';
    tags.push(el('span', { className: 'rpr-tag rpr-removed', text: label }));
  }
  return [
    renderMeta(post, prepared.service, nowMs),
    link(post.permalink, 'rpr-title', decodeEntities(post.title)),
    ...(tags.length > 0 ? [el('div', { className: 'rpr-tags' }, ...tags)] : []),
    ...renderPostContent(post, prepared.liveImages),
    renderActions(post),
  ];
}

/**
 * Build the feed entry for a comment.
 * @param comment - The comment.
 * @param prepared - How it was prepared.
 * @param nowMs - Current time in ms.
 * @returns The entry's children.
 */
function renderComment(
  comment: ArchivedComment,
  prepared: PreparedItem,
  nowMs: number,
): HTMLElement[] {
  const thread = comment.linkTitle
    ? [
        el('span', { className: 'rpr-dot', text: '•' }),
        link(comment.permalink, 'rpr-thread', decodeEntities(comment.linkTitle)),
      ]
    : [];
  return [
    renderMeta(comment, prepared.service, nowMs, ...thread),
    el('div', { className: 'rpr-byline' }, el('strong', { text: comment.author }), ' commented'),
    renderBody(comment.body, 'rpr-body'),
    renderActions(comment),
  ];
}

/**
 * Build the feed entry for a restored post or comment.
 * @param prepared - The item and its usable images.
 * @param nowMs - Current time in ms.
 * @returns An `<article>` marked as this script's, carrying the item's fullname.
 * @example
 * ```typescript
 * feed.append(renderItem({ item: post, service: 'PullPush', liveImages: [] }));
 * ```
 */
export function renderItem(prepared: PreparedItem, nowMs = Date.now()): HTMLElement {
  const { item } = prepared;
  const children =
    item.kind === 'post' ? renderPost(item, prepared, nowMs) : renderComment(item, prepared, nowMs);
  return el(
    'article',
    {
      className: `rpr-item rpr-${item.kind}`,
      attrs: { [OWN_ATTRIBUTE]: 'item', 'data-rpr-id': item.fullname },
    },
    ...children,
  );
}
