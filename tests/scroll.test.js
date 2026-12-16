import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnchors, invertAnchors, mapScroll } from '../js/lib/scroll.js';

test('buildAnchors adds end points and sorts', () => {
  assert.deepEqual(
    buildAnchors(
      [
        { source: 200, target: 500 },
        { source: 100, target: 300 },
      ],
      400,
      1000,
    ),
    [
      { source: 0, target: 0 },
      { source: 100, target: 300 },
      { source: 200, target: 500 },
      { source: 400, target: 1000 },
    ],
  );
});

test('buildAnchors drops anchors that go backwards or out of range', () => {
  const anchors = buildAnchors(
    [
      { source: 100, target: 300 },
      { source: 150, target: 200 },
      { source: 150, target: 400 },
      { source: 900, target: 950 },
      { source: Number.NaN, target: 10 },
    ],
    400,
    1000,
  );
  assert.deepEqual(anchors, [
    { source: 0, target: 0 },
    { source: 100, target: 300 },
    { source: 150, target: 400 },
    { source: 400, target: 1000 },
  ]);
});

test('mapScroll interpolates between anchors and clamps at the ends', () => {
  const anchors = buildAnchors([{ source: 100, target: 300 }], 200, 400);
  assert.equal(mapScroll(anchors, -10), 0);
  assert.equal(mapScroll(anchors, 0), 0);
  assert.equal(mapScroll(anchors, 50), 150);
  assert.equal(mapScroll(anchors, 100), 300);
  assert.equal(mapScroll(anchors, 150), 350);
  assert.equal(mapScroll(anchors, 200), 400);
  assert.equal(mapScroll(anchors, 999), 400);
  assert.equal(mapScroll([], 50), 0);
});

test('mapScroll works when the source pane does not scroll', () => {
  const anchors = buildAnchors([{ source: 10, target: 20 }], 0, 500);
  assert.deepEqual(anchors, [{ source: 0, target: 0 }]);
  assert.equal(mapScroll(anchors, 0), 0);
});

test('invertAnchors maps the other way', () => {
  const anchors = buildAnchors([{ source: 100, target: 300 }], 200, 400);
  const back = invertAnchors(anchors);
  assert.equal(mapScroll(back, 300), 100);
  assert.equal(mapScroll(back, 350), 150);
  assert.equal(mapScroll(back, 150), 50);
});
