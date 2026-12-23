import test from "node:test";
import assert from "node:assert/strict";
import { mix, contrast, hue, hex } from "../public/js/colour.js";

test("every mix a writer can make is readable", () => {
    for (const dark of [true, false]) for (let rim = 0; rim <= 360; rim += 15) for (let tint = 0; tint <= 360; tint += 30) {
        const c = mix(dark, rim, tint), at = JSON.stringify([dark, rim, tint, c]);
        assert.ok([c.ink, c.paper, c.edge].every(h => /^#[0-9a-f]{6}$/.test(h)), at);
        assert.ok(contrast(c.ink, c.paper) >= 7, at);
        assert.ok(contrast(c.edge, c.paper) >= 4.5, at);
    }
});
test("a hue survives the trip to hex and back", () => {
    for (const h of [20, 110, 200, 300]) assert.ok(Math.abs(hue(hex(.6, .1, h)) - h) < 3);
});
