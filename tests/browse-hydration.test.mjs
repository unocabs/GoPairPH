import assert from 'node:assert/strict';
import test from 'node:test';
import { hydrateBrowseSections } from '../src/lib/browseHydration.ts';
import { buildBrowseSections } from '../src/lib/browseSections.ts';

test('only the visible batch is hydrated, preserving recommendation and rotation order', async () => {
  const candidates = Array.from({ length: 240 }, (_, i) => ({ id: `shoe-${i}` }));
  const ranked = buildBrowseSections(candidates, true, {
    'shoe-2': { matchesSize: true }, 'shoe-4': { nearYou: true },
  }, { visibleLimit: 24 });
  let requested;
  const result = await hydrateBrowseSections(ranked, async ids => {
    requested = ids;
    // Database IN results are not ordered. Fresh details must replace candidates.
    return [...ids].reverse().map(id => ({ id, price_php: 1200, description: 'Full details' }));
  });
  assert.equal(requested.length, 24);
  assert.equal(new Set(requested).size, 24);
  assert.deepEqual(result.map(s => s.shoes.map(shoe => shoe.id)), ranked.map(s => s.shoes.map(shoe => shoe.id)));
  assert.ok(result.every(s => s.shoes.every(shoe => shoe.price_php === 1200 && shoe.description)));
  assert.equal(candidates[0].price_php, undefined);
});

test('a shoe unavailable at the details read is omitted rather than rendered from stale candidates', async () => {
  const result = await hydrateBrowseSections([{ kind: 'all', shoes: [{ id: 'sold' }, { id: 'active' }] }],
    async () => [{ id: 'active', price_php: 800 }]);
  assert.deepEqual(result[0].shoes, [{ id: 'active', price_php: 800 }]);
});

test('empty results skip the details query and failed reads do not render incomplete cards', async () => {
  assert.deepEqual(await hydrateBrowseSections([], () => assert.fail('unexpected query')), []);
  await assert.rejects(hydrateBrowseSections([{ shoes: [{ id: 'a' }] }], async () => { throw new Error('unavailable'); }), /unavailable/);
});
