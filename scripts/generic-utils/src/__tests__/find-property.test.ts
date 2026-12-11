import { describe, expect, it } from 'vitest';
import { findProperty } from '../find-property';

const data = {
  users: [{ contact: { email: 'bob@example.com' } }, { contact: { email: 'bill@example.com' } }],
};

describe('findProperty', () => {
  it('returns the first match with its accessor path', () => {
    expect(findProperty(data, 'email')).toEqual({
      property: 'users[0].contact.email',
      value: 'bob@example.com',
    });
  });

  it('returns every match with findAll', () => {
    expect(findProperty(data, 'email', true).map((match) => match.property)).toEqual([
      'users[0].contact.email',
      'users[1].contact.email',
    ]);
  });

  it('returns null, or [] with findAll, when nothing matches', () => {
    expect(findProperty(data, 'phone')).toBeNull();
    expect(findProperty(data, 'phone', true)).toEqual([]);
  });

  it.each([
    [{ 'weird key': { id: 1 } }, 'id', '["weird key"].id'],
    [{ 'say "hi"': { id: 1 } }, 'id', '["say \\"hi\\""].id'],
    [[{ id: 1 }], 'id', '[0].id'],
  ])('formats %j path to %s as %s', (root, key, expected) => {
    expect(findProperty(root, key)?.property).toBe(expected);
  });

  it('matches RegExps and lists of targets', () => {
    const root = { userId: 1, nested: { orderId: 2, name: 'x' } };
    expect(findProperty(root, /Id$/, true).map((m) => m.property)).toEqual([
      'userId',
      'nested.orderId',
    ]);
    expect(findProperty(root, ['name', /^user/], true).map((m) => m.property)).toEqual([
      'userId',
      'nested.name',
    ]);
  });

  it('is not tripped up by a global RegExp', () => {
    const root = { aId: 1, bId: 2 };
    expect(findProperty(root, /Id/g, true)).toHaveLength(2);
  });

  it('reports a parent before its nested matches', () => {
    const root = { id: { id: 1 } };
    expect(findProperty(root, 'id', true).map((m) => m.property)).toEqual(['id', 'id.id']);
  });

  it('survives circular references and throwing getters', () => {
    const root: Record<string, unknown> = { a: { target: 1 } };
    root.self = root;
    Object.defineProperty(root, 'boom', {
      enumerable: true,
      get: () => {
        throw new Error('nope');
      },
    });
    expect(findProperty(root, 'target', true)).toEqual([{ property: 'a.target', value: 1 }]);
  });

  it.each([null, undefined, 42, 'text'])('returns null for a primitive root (%j)', (root) => {
    expect(findProperty(root, 'x')).toBeNull();
  });
});
