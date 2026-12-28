import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageBounds, insideImage, OLD_MAP, onImage, PLAIN_MAP, readMapStyle, restyle, sameMap, shownImage, wrapped } from '../src/lib/ui/mapStyle.ts';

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

test('image du MJ : ses places se distinguent de celles du monde', () => {
	const image = { path: 'carte/t/a.jpg', w: 4000, h: 2000 };
	assert.deepEqual(readMapStyle({ image, surImage: true }), { ...PLAIN_MAP, image, surImage: true });
	assert.deepEqual(readMapStyle({ image: { ...image, path: 'registre/t/a.jpg' }, surImage: true }), PLAIN_MAP);
	assert.deepEqual([shownImage({ ...PLAIN_MAP, image, surImage: true }), shownImage({ ...PLAIN_MAP, image })], [image, undefined]);
	assert.deepEqual(imageBounds(image), [[-20, 200], [20, 280]]);
	assert.deepEqual(insideImage({ lat: 50, lng: 190 }, image), { lat: 20, lng: 200 });
	assert.deepEqual([wrapped({ lat: 1, lng: 190 }), wrapped({ lat: 1, lng: 180 }), wrapped({ lat: 1, lng: -200 })].map((x) => x.lng), [-170, 180, 160]);
	assert.deepEqual([onImage({ lng: 200 }), onImage({ lng: 180 }), onImage({ lng: null })], [true, false, false]);
});
