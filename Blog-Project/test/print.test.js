import test from "node:test";
import assert from "node:assert/strict";
import { parsePrint, slugify, imageType } from "../src/utils/print.js";

const ok = { src: "/prints/goya.webp", ink: "#ffffff", paper: "#000000", edge: "#ff0000" };

test("a print is cleaned, and absent is not the same as removed", () => {
    assert.equal(parsePrint(undefined), undefined);
    assert.equal(parsePrint(""), null);
    const p = parsePrint(JSON.stringify({ ...ok, grey: 9, focus: ["x"], low: 0.8, high: 0.1, evil: 1 }));
    assert.deepEqual([p.grey, p.focus, p.evil, p.high > p.low, p.zoom], [1, [0.5, 0.5], undefined, true, 1]);
});
test("a print cannot smuggle in other addresses or css", () => {
    for (const bad of [{ src: "https://x.y/a.webp" }, { src: "/prints/../../.env" }, { ink: "red;background:url(x)" }])
        assert.throws(() => parsePrint({ ...ok, ...bad }));
    assert.equal(parsePrint({ ...ok, card: "//evil" }).card, undefined);
    assert.throws(() => parsePrint("{nope"));
});
test("links are readable", () => {
    assert.equal(slugify("Do you have any Original Thoughts of your Own??"), "do-you-have-any-original-thoughts-of-your-own");
    assert.equal(slugify("Adi’s Café"), "adis-cafe");
    assert.equal(slugify("???"), "essay");
});
test("only real images are images", () => {
    assert.equal(imageType(Buffer.from("<svg onload=alert(1)>")), null);
    assert.equal(imageType(Buffer.from("RIFF0000WEBPVP8 ")), "image/webp");
});
