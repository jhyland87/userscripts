import { describe, expect, it } from 'vitest';
import { ClaudeError, getErrorMessage } from '../http';

describe('getErrorMessage', () => {
  it.each([
    ['{"error":{"message":"Slow down"}}', 'Slow down'],
    ['{"error":{}}', 'HTTP 429'],
    ['<html>', 'HTTP 429'],
    ['', 'HTTP 429'],
  ])('%s -> %s', (body, expected) => {
    expect(getErrorMessage(429, body)).toBe(expected);
  });
});

describe('ClaudeError', () => {
  it('carries the status and the API message', () => {
    const error = new ClaudeError(401, '{"error":{"message":"bad key"}}');
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(401);
    expect(error.message).toBe('bad key');
  });
});
