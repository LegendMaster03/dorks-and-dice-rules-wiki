// Isolated authoritative-interface fixture: real API adapter, reader, dispatcher and DOM.
// This does not run a Rules Core host or prove production publication/cache invalidation.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { installNativeReferenceApi } from "../src/RulesWiki.Web/wwwroot/rules-reference-api.js";
import { createRulesetReader } from "../src/RulesWiki.Web/wwwroot/native-presentation.js";
import { renderNativeDetail } from "../src/RulesWiki.Web/wwwroot/native-rule-detail.js";

const dom = new JSDOM('<main id="reader"></main>', {
    url: "https://site.test/rules/class.bard", pretendToBeVisual: true
});
for (const key of ["window", "document", "Element", "HTMLElement", "Node", "Event"])
    globalThis[key] = dom.window[key];
const mount = document.querySelector("#reader");
const rulesetId = "first-party-001";
let fingerprint = "a".repeat(64);
const bardId = "class.bard", systemId = "rule.bard-artistic-expressions";
const expression = i => ({
    id: "artistic-expression.test.e" + i, kind: "artistic-expression",
    name: "Expression " + i, parentClass: bardId, minimumBardLevel: 1,
    description: "Authored Expression " + i,
    castingMethodGrant: { methods: ["vocal"] }
});
const technique = i => ({
    id: "artistic-technique.test.t" + i, kind: "artistic-technique", name: "Technique " + i,
    parentExpression: expression(0).id, minimumBardLevel: 3,
    description: "Authored Technique " + i, prerequisite: { minimumLevel: 1 }
});
const records = new Map();
const add = record => records.set(record.id, record);
const ids = Array.from({length: 16}, (_, i) => expression(i).id);
add({ id: bardId, kind: "class", name: "Bard", definition: {
    description: "Authored Bard", artisticExpressionRuleId: systemId,
    spellcasting: { ability: "charisma" }, progression: [{ level: 1, featureGrants: [] }]
}});
add({ id: systemId, kind: "rule", name: "Artistic Expressions", classId: bardId, expressionIds: ids });
for (let i = 0; i < ids.length; i++) add(expression(i));
// Synthetic authored feature shapes exercise automatic Expression progression
// separately from elective Techniques. No Bard balance decisions are implied.
const expressionFeatureId = "class-feature.test.expression-advance";
add({ id: expressionFeatureId, kind: "class-feature", name: "Authored linked feature",
    description: "Feature detail supplied by the catalog." });
records.get(expression(0).id).features = [
    { level: 1, name: "Foundation", description: "Foundational Expression rule." },
    { level: 8, name: "Ordinary improvement", description: "Granted by the Expression at this level." }
];
records.get(expression(0).id).progression = [
    { level: 4, featureGrants: [expressionFeatureId] },
    { level: 12, featureGrants: [expressionFeatureId] }
];
for (let i = 0; i < 105; i++) add(technique(i));
add({ ...technique(106), parentExpression: expression(1).id });
add({ ...expression(50), parentClass: "class.other" });
const reads = [];
const api = installNativeReferenceApi({ async operation(name, args) {
    assert.equal(args[0], rulesetId);
    if (name === "searchNativeRules") {
        const { category, limit, offset } = args[1];
        reads.push({ category, offset });
        const matching = [...records.values()].filter(record => record.kind === category);
        return { rulesetId, fingerprint, total: matching.length, offset, limit,
            rules: matching.slice(offset, offset + limit).map(({ id, name, kind }) => ({id, name, kind})) };
    }
    if (name === "getNativeRule") {
        const record = records.get(args[1]);
        if (!record) throw new Error("rule_not_found");
        return { rulesetId, fingerprint, rule: { id: record.id, name: record.name,
            kind: record.kind, definition: record } };
    }
    throw new Error("Unexpected operation: " + name);
}});
async function wait(predicate) {
    for (let i = 0; i < 150; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail("Class reference did not settle: " + mount.textContent.slice(0, 1000));
}
async function open(id) {
    const context = { rulesetId, fingerprint };
    const reader = createRulesetReader(api, context);
    await renderNativeDetail(mount, await reader.resolve(id), () => {}, null, { context, reader });
    return reader;
}
await open(bardId);
await wait(() => mount.querySelectorAll(".native-class-choice-directory li").length === 16);
assert.equal(mount.querySelector("#native-class-overview").hidden, false);
assert.equal(mount.querySelector("#native-class-customization").hidden, true);
const categoryLink = [...mount.querySelectorAll(".native-class-navigation a")].find(link => link.textContent === "Artistic Expressions");
assert.ok(categoryLink);
categoryLink.click();
assert.equal(mount.querySelector("#native-class-overview").hidden, true);
assert.equal(mount.querySelector("#native-class-customization").hidden, false);
assert.match(mount.textContent, /Authored Expression 0/);
const search = mount.querySelector('.native-class-choice-directory').parentElement.querySelector('input[type="search"]');
assert.ok(search);
search.value = "Expression 15";
search.dispatchEvent(new Event("input", { bubbles: true }));
assert.equal(mount.querySelectorAll(".native-class-choice-directory li:not([hidden])").length, 1);
assert.equal(mount.querySelector(".native-class-choice-directory li:not([hidden]) a").getAttribute("href"),
    "/rules/" + expression(15).id);

// The nested catalog exercises the normal bounded page reads and exact reverse ownership.
const staleReader = await open(expression(0).id);
await wait(() => mount.querySelectorAll("[data-option-id]").length === 105);
assert.ok(reads.some(read => read.category === "artistic-technique" && read.offset === 100));
const featureSchedule = mount.querySelector(".native-class-option-progression");
assert.ok(featureSchedule, "Expression has its own ordinary feature progression");
assert.deepEqual([...featureSchedule.querySelectorAll("tbody th")].map(th => Number(th.textContent)), [1, 4, 8, 12]);
assert.equal(featureSchedule.querySelectorAll('a[href="/rules/' + expressionFeatureId + '"]').length, 2);
assert.match(mount.textContent, /Granted by the Expression at this level/);
assert.equal(featureSchedule.querySelectorAll("[data-option-id]").length, 0);
assert.equal(mount.querySelector('[data-option-id="' + expressionFeatureId + '"]'), null,
    "Ordinary Expression features must not enter the elective Technique catalog");
assert.equal(mount.querySelector('[data-option-id="' + technique(106).id + '"]'), null);
let row = mount.querySelector('[data-option-id="' + technique(0).id + '"]');
row.querySelector("details").open = true;
await wait(() => row.textContent.includes("Authored Technique 0"));
assert.match(row.textContent, /Prerequisites/);

// Publish an isolated next snapshot through the same interface, with no renderer change.
fingerprint = "b".repeat(64);
add({ ...expression(16), features: [{ level: 11, name: "Revised ordinary feature", description: "Reclassified in the new snapshot." }] });
records.get(systemId).expressionIds = [...ids.slice(1), expression(16).id];
records.delete(expression(0).id);
add({ ...technique(106), id: "artistic-technique.test.new", parentExpression: expression(16).id,
    description: "Changed mechanics", minimumBardLevel: 6, prerequisite: { minimumLevel: 2 } });
await assert.rejects(() => staleReader.resolve(expression(1).id));
await open(bardId);
await wait(() => mount.querySelector('[data-option-id="' + expression(16).id + '"]'));
assert.equal(mount.querySelector('[data-option-id="' + expression(0).id + '"]'), null);
await open(expression(16).id);
assert.deepEqual([...mount.querySelectorAll(".native-class-option-progression tbody th")].map(th => Number(th.textContent)), [11]);
assert.match(mount.textContent, /Reclassified in the new snapshot/);
assert.doesNotMatch(mount.textContent, /Ordinary improvement/);
await wait(() => mount.querySelector('[data-option-id="artistic-technique.test.new"]'));
row = mount.querySelector('[data-option-id="artistic-technique.test.new"]');
assert.match(row.textContent, /Level 6\+/);
row.querySelector("details").open = true;
await wait(() => row.textContent.includes("Changed mechanics"));
assert.match(row.textContent, /Prerequisites/);
console.log("V12 class reference: authoritative-interface fixture, nested ownership, pagination, stale snapshot, add/remove and description update OK");
dom.window.close();
