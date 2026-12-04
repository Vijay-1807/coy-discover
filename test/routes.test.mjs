import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { GET as feed } from '../app/feed/route.js';
import { GET as matches } from '../app/matches/route.js';
import { POST as swipe } from '../app/swipe/route.js';

const post = body => swipe(new Request('http://localhost/swipe', { method: 'POST', body }));
const decide = (profileId, direction) => post(JSON.stringify({ profileId, direction }));

test('HTTP contract keeps private likes private and commits each decision once', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'coy-routes-'));
  const file = join(dir, 'state.json');
  const original = process.env.COY_DATA_FILE;
  const initial = JSON.stringify({ incoming: ['p1', 'p2'], swipes: {} });
  writeFileSync(file, initial);
  process.env.COY_DATA_FILE = file;
  t.after(() => {
    if (original === undefined) delete process.env.COY_DATA_FILE;
    else process.env.COY_DATA_FILE = original;
    rmSync(dir, { recursive: true, force: true });
  });

  const response = feed();
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { profiles } = await response.json();
  assert.equal(profiles.length, 32);
  assert.ok(profiles.every(profile => Object.keys(profile).sort().join() === 'age,bio,city,id,interests,name,photo'));

  for (const body of ['{', 'null', '[]', '{"profileId":1,"direction":"like"}',
    '{"profileId":"p1","direction":"right"}']) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal((await decide('unknown', 'like')).status, 404);
  assert.equal(readFileSync(file, 'utf8'), initial);

  const responses = await Promise.all([decide('p1', 'like'), decide('p1', 'like')]);
  assert.deepEqual(responses.map(r => r.status), [200, 200]);
  const [first, retry] = (await Promise.all(responses.map(r => r.json())))
    .sort((a, b) => Number(b.createdMatch) - Number(a.createdMatch));
  assert.deepEqual(first, { createdMatch: true, match: profiles[0] });
  assert.deepEqual(retry, { createdMatch: false });
  assert.equal((await decide('p1', 'pass')).status, 409);

  const onIncomingLike = await decide('p2', 'pass');
  const onOtherProfile = await decide('p3', 'pass');
  assert.deepEqual(await onIncomingLike.json(), { createdMatch: false });
  assert.deepEqual(await onOtherProfile.json(), { createdMatch: false });
  assert.deepEqual((await matches().json()).matches, [profiles[0]]);
  assert.deepEqual((await feed().json()).profiles, profiles.slice(3));
});
