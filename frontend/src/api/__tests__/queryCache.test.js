import { beforeEach, describe, expect, it } from 'vitest';
import api from '../client';
import { cachedGet, peekQuery } from '../queryCache';

let calls;
let fail;

beforeEach(() => {
  calls = [];
  fail = false;
  localStorage.setItem('token', 'student-a');
  api.defaults.adapter = async (config) => {
    calls.push(`${config.method} ${config.url}`);
    if (fail) throw Object.assign(new Error('boom'), { config });
    return { data: { n: calls.length }, status: 200, statusText: 'OK', headers: {}, config };
  };
});

describe('cachedGet', () => {
  it('shares one request between concurrent callers and reuses the result', async () => {
    await Promise.all([cachedGet('/analytics/me'), cachedGet('/analytics/me')]);
    await cachedGet('/analytics/me');
    expect(calls).toHaveLength(1);
    expect(peekQuery('/analytics/me')).toEqual({ n: 1 });
  });

  it('re-reads after a write, but not after analytics event logging', async () => {
    await cachedGet('/analytics/me');
    await api.post('/analytics/events', {});
    await cachedGet('/analytics/me');
    expect(calls.filter((c) => c === 'get /analytics/me')).toHaveLength(1);
    await api.post('/attempts', {});
    expect(peekQuery('/analytics/me')).toBeUndefined();
    await cachedGet('/analytics/me');
    expect(calls.filter((c) => c === 'get /analytics/me')).toHaveLength(2);
  });

  it('does not keep a read that overlapped a write', async () => {
    const read = cachedGet('/analytics/me');
    const write = api.post('/attempts', {});
    await Promise.all([read, write]);
    expect(peekQuery('/analytics/me')).toBeUndefined();
  });

  it('keeps the subject list cached across writes, but not across a profile change', async () => {
    await cachedGet('/questions/subjects-topics');
    await api.post('/attempts', {});
    await cachedGet('/questions/subjects-topics');
    expect(calls.filter((c) => c === 'get /questions/subjects-topics')).toHaveLength(1);
    await api.patch('/auth/profile', { targetExam: 'JEE' });
    await cachedGet('/questions/subjects-topics');
    expect(calls.filter((c) => c === 'get /questions/subjects-topics')).toHaveLength(2);
  });

  it('never serves one account the data of another', async () => {
    await cachedGet('/analytics/me');
    localStorage.setItem('token', 'student-b');
    expect(peekQuery('/analytics/me')).toBeUndefined();
    await cachedGet('/analytics/me');
    expect(calls).toHaveLength(2);
  });

  it('does not cache failures', async () => {
    fail = true;
    await expect(cachedGet('/analytics/me')).rejects.toThrow('boom');
    fail = false;
    await cachedGet('/analytics/me');
    expect(calls).toHaveLength(2);
  });
});