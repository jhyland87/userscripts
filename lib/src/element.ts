import { GM } from 'vite-plugin-monkey/dist/client';

/** Inline style values accepted by {@link el}. */
export type StylePatch = Partial<CSSStyleDeclaration>;

/** Everything {@link el} can set on a new element in one call. */
export interface ElementProps {
  readonly id?: string;
  readonly className?: string;
  /** Set as `textContent` (never parsed as HTML). */
  readonly text?: string;
  /** Tooltip text. */
  readonly title?: string;
  readonly style?: StylePatch;
  /** Plain attributes, e.g. `{ role: 'button', type: 'search' }`. */
  readonly attrs?: Readonly<Record<string, string>>;
  /** `data-*` values, keyed as in `element.dataset`. */
  readonly dataset?: Readonly<Record<string, string>>;
  /** Event listeners, keyed by event type. */
  readonly on?: Readonly<Record<string, (event: Event) => void>>;
}

/**
 * Create an element, set its properties and listeners, and append children.
 *
 * Built with `GM.addElement` (needs `@grant GM.addElement`), given a detached
 * fragment as parent so nothing lands in the live page before the caller places it.
 * @category Utilities
 * @group DOM
 * @param tag - The tag to create.
 * @param props - Id, class, text, attributes, styles and listeners to set.
 * @param children - Nodes or strings to append, in order.
 * @returns The new, still-detached element.
 * @throws Error when the manager returns a Promise instead of an element.
 * @example
 * ```typescript
 * el('span', { className: 'badge', attrs: { role: 'button' } }, 'Hi');
 * // <span class="badge" role="button">Hi</span>
 * ```
 * @source
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElementProps = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = GM.addElement(document.createDocumentFragment(), tag, {
    ...(props.id !== undefined && { id: props.id }),
    ...(props.className !== undefined && { class: props.className }),
    ...(props.title !== undefined && { title: props.title }),
    ...props.attrs,
  });
  if (node instanceof Promise) {
    throw new Error(`GM.addElement returned a Promise for <${tag}>; expected an element`);
  }
  // GM.addElement only takes attributes; text, styles and listeners are plain DOM calls.
  if (props.text !== undefined) node.textContent = props.text;
  if (props.style) Object.assign(node.style, props.style);
  Object.assign(node.dataset, props.dataset);
  for (const [type, listener] of Object.entries(props.on ?? {})) {
    node.addEventListener(type, listener);
  }
  node.append(...children);
  return node;
}
