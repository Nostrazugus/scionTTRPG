import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OLD_MAP, PLAIN_MAP, readMapStyle, restyle, sameMap } from '../src/lib/ui/mapStyle.ts';

const layer = (id: string, type: string, from?: string) => ({ id, type, ...(from && { 'source-layer': from }) });
const base = { version: 8, layers: [layer('background', 'background'), layer('water', 'fill', 'water'), layer('road_minor', 'line', 'transportation'), layer('road_shield', 'symbol', 'transportation_name'), layer('building', 'fill', 'building'), layer('label_city', 'symbol', 'place')] };
const ids = (s: Partial<typeof PLAIN_MAP>) => restyle(base, { ...PLAIN_MAP, ...s }).layers.map((l) => l.id).join();

test('style de carte : chaque case masque les siens, la mer reste', () => {
	assert.equal(ids({ sansRoutes: true }), 'background,water,building,label_city');
	assert.equal(ids({ sansNoms: true }), 'background,water,road_minor,building');
	assert.equal(ids({ sansBatiments: true }), 'background,water,road_minor,road_shield,label_city');
	assert.equal(ids(OLD_MAP), 'background,water');
	assert.equal(restyle(base, OLD_MAP).layers[0].paint?.['background-color'], '#ead9b5');
	assert.equal('paint' in base.layers[0], false);
	assert.deepEqual([readMapStyle(null), readMapStyle({ sansRoutes: 1, parchemin: true })], [PLAIN_MAP, { ...PLAIN_MAP, parchemin: true }]);
	assert.equal(sameMap(OLD_MAP, readMapStyle({ ...OLD_MAP })), true);
});
