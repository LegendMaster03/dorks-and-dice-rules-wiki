// Browser transport, native API adapter, reader and DOM with a simulated HTTP upstream.
// This does not run a Rules Core host or prove production publication/cache invalidation.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { RulesCoreApi } from "../src/RulesWiki.Web/wwwroot/api.js";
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
const baseFeatureId = "class-feature.test.arbitrary-identity";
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
    spellcasting: { ability: "charisma" }, progression: Array.from({length:20}, (_, index) =>
        ({ level: index+1, featureGrants: index === 0 ? [baseFeatureId] : [] }))
}});
add({ id: baseFeatureId, kind: "class-feature", name: "Canonical base feature", parentClass: bardId,
    description: "Base feature rules from the catalog." });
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
async function fixtureOperation(name, args) {
    assert.equal(args[0], rulesetId);
    if (name === "searchNativeRules") {
        const { category, limit, offset } = args[1];
        reads.push({ category, offset });
        const matching = [...records.values()].filter(record => record.kind === category);
        return { rulesetId, fingerprint, total: matching.length, offset, limit,
            rules: matching.slice(offset, offset + limit).map(({ id, name, kind }) => ({id, name, kind})) };
    }
    if (name === "getNativeClassReference") {
        const [ruleset, requestedFingerprint, id, inputs] = args;
        assert.equal(ruleset, rulesetId);
        reads.push({ preview: id, inputs });
        const level = inputs.level ?? 2;
        const batchFixture = id === "artistic-expression.test.batch";
        const options = [{value:37,label:"Sweet"},{value:83,label:"Bitter"}];
        const assignments=[inputs.portion0??37,inputs.portion1??83];
        return { contractVersion: 1, rulesetId, fingerprint, ruleId: id,
            preview: id === "artistic-expression.test.presentation" ? {
                title:"Presentation fixture",description:"Calculated reference",controls:[{key:"level",label:"Class level",kind:"number",value:level,min:1,max:20,step:1}],
                availabilityMessage: level===2 ? "Available at Example level 7." : null,
                facts:[{label:"Uses",value:level===2?"Not yet available":"3"},{label:"Recovery",value:"Long Rest"}],
                tables:[{title:"Exact fixture presets",columns:["Size","Area"],rows:[["Small","9"]],detailOnly:true}],
                groups:[{title:"Calculated activities",cards:[{title:"Activity heading from Core",activityId:"test-shared",
                    description:"Duplicated prose from projection",facts:[{label:"Magnitude",value:"Returned "+level}]}]}]
            } : batchFixture ? {
                title:"Batch fixture",description:"Core-only assignments",facts:[],tables:[],
                controls:assignments.map((v,i)=>({key:"portion"+i,label:"Portion "+(i+1),kind:"choice",value:v,options,group:"Individual portion flavors"})),
                groups:[{title:"Magical flavors",cards:options.map(o=>({title:o.label,facts:[{label:"Effect",value:"Authored "+o.label}]}))},
                    {title:"Hypothetical prepared batch",cards:assignments.map((v,i)=>({title:"Portion "+(i+1),facts:[{label:"Flavor",value:options.find(o=>o.value===v).label}]}))}]
            } : id === bardId ? {
                title:"Shared resource fixture",description:"Core resource values",controls:[],facts:[],
                tables:[{title:"Level-by-level resource reference",columns:["Bard level","Authored die"],
                    rows:Array.from({length:20},(_,i)=>[String(i+1), "Returned die "+(i+1)])}]
            } : id === expression(16).id || id === specialty(0).id ? {
                title: "Core supplied calculated reference", description: "Hypothetical fixture only",
                controls: [{ key: "level", label: "Example level", kind: "number", value: level, min: 1, max: 20, step: 1, disabled: false },
                    {key:"technique",label:"Hypothetical technique",kind:"boolean",value:level>=9 && Boolean(inputs.technique),disabled:level<9,
                     help:"Available for hypothetical preview at Bard level 9."},
                    { key: "batchFlavor", label: "Example selection", kind: "choice", value: inputs.batchFlavor ?? 1,
                        options: [{ value: 1, label: "First option from API" }, { value: 8, label: "Second option from API" }], group: "Advanced controls" }],
                facts: [{ label: "Core supplied result", value: "Result from API for " + level }],
                tables: [{ title: "Core supplied table", columns: ["Level", "Result"], rows: [[String(level), "Current authored output"]] }],
                groups: [{ title: "Returned effects", cards: [{ title: "Returned effect " + level, description: "Current effect prose",
                    facts: [{ label: "Returned magnitude", value: "Magnitude from API " + level }] }] }],
                meters: [{ label: "Returned capacity", value: level, maximum: 20, unit: "units" }],
                charts: [{ title: "Returned progression", xLabel: "Level", series: [{ name: "Returned series",
                    points: [{x:1,y:2},{x:level,y:level+1}] }] }],
                sizeComparisons: [{ title: "Returned dimensions", sizes: [{ label: "First size", width: 3, height: 3, depth: 3, unit: "ft",
                    requiredCapacity: "Returned area", geometryEligible: level > 4, status: level > 4 ? "eligible" : "unavailable" }] }]
            } : null };
    }
    if (name === "getNativeRule") {
        reads.push({ detail: args[1] });
        const record = records.get(args[1]);
        if (!record) throw new Error("rule_not_found");
        return { rulesetId, fingerprint, rule: { id: record.id, name: record.name,
            kind: record.kind, definition: record } };
    }
    throw new Error("Unexpected operation: " + name);
}
const api = installNativeReferenceApi(new RulesCoreApi({apiBaseUrl:"https://site.test/tool-host/rules-wiki/api"}));
globalThis.fetch = async (url, config) => {
    const path = new URL(url).pathname;
    assert.match(path, /^\/tool-host\/rules-wiki\/api\/upstream\/_rules-wiki\/operations\/[a-zA-Z]+$/);
    assert.equal(config.method, "POST");
    assert.equal(config.credentials, "same-origin");
    assert.equal(config.cache, "no-store");
    assert.equal(config.headers.get("Content-Type"), "application/json");
    const payload = await fixtureOperation(path.split("/").at(-1), JSON.parse(config.body).arguments);
    return new Response(JSON.stringify(payload), {headers: {"Content-Type":"application/json"}});
};
assert.throws(() => api.operation("arbitraryWrite", []), /read-only/);
async function wait(predicate) {
    for (let i = 0; i < 150; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail("Class reference did not settle: " + mount.textContent.slice(0, 1000));
}
async function open(id, withPreview = false) {
    const context = { rulesetId, fingerprint };
    const reader = createRulesetReader(api, context, withPreview ? { id: rulesetId, fingerprint,
        capabilities: { read: true, write: false, classReferenceContractVersion: 1 } } : null);
    await renderNativeDetail(mount, await reader.resolve(id), () => {}, null, { context, reader });
    return reader;
}
await open(bardId);
await wait(() => mount.querySelectorAll(".native-class-choice-directory li").length === 16);
assert.equal(mount.querySelector("#native-class-overview").hidden, false);
assert.equal(mount.querySelectorAll(".native-class-overview-card .native-class-choice-symbol").length, 3);
assert.equal(mount.querySelectorAll(".native-class-overview-card .native-class-overview-explanation").length, 3);
assert.equal(mount.querySelectorAll(".native-class-overview-card .native-class-explore").length,1);
assert.match(mount.querySelector(".native-class-overview-card .native-class-explore").textContent,/Expressions, Specializations and Techniques/);
assert.deepEqual([...mount.querySelectorAll(".native-class-overview-card h3")].map(n=>n.textContent),
    ["Artistic Expression","Artistic Specializations","Artistic Techniques"]);
assert.match(mount.querySelector(".native-class-overview-card").textContent,/associated training, and Casting Method/);
assert.ok(mount.querySelector(".native-class-overview-card .symbol-specialization"));
assert.ok(mount.querySelector(".native-class-overview-card .symbol-technique"));
assert.equal(mount.querySelector("#native-class-customization").hidden, true);
assert.equal(reads.some(read => read.detail === baseFeatureId), false, "Feature reads remain deferred on overview");
mount.querySelector('.native-class-navigation a[href="#native-class-progression"]').click();
await wait(() => mount.querySelector(".native-class-feature-short").textContent === "Canonical base feature");
const categoryLink = [...mount.querySelectorAll(".native-class-navigation a")].find(link => link.textContent === "Artistic Expressions");
assert.ok(categoryLink);
categoryLink.click();
assert.equal(mount.querySelector("#native-class-overview").hidden, true);
assert.equal(mount.querySelector("#native-class-customization").hidden, false);
assert.match(mount.textContent, /Authored Expression 0/);
assert.equal(reads.some(read => read.detail === expression(50).id), false, "Unreferenced Expression must not be hydrated");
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
await wait(() => featureSchedule.textContent.includes("Authored linked feature"));
assert.match(mount.querySelector(".native-class-linked-features").textContent, /Feature detail supplied by the catalog/);
assert.match(mount.textContent, /Granted by the Expression at this level/);
assert.equal(featureSchedule.querySelectorAll("[data-option-id]").length, 0);
assert.equal(mount.querySelector('[data-option-id="' + expressionFeatureId + '"]'), null,
    "Ordinary Expression features must not enter the elective Technique catalog");
assert.equal(mount.querySelector('[data-option-id="' + technique(106).id + '"]'), null);
let row = mount.querySelector('[data-option-id="' + technique(0).id + '"]');
row.querySelector("details").open = true;
await wait(() => row.textContent.includes("Authored Technique 0"));
assert.match(row.textContent, /Prerequisites/);

// Reconcile the V13 authored relationship, including nonselectable draft records
// and a cross-parent record deliberately referenced in error.
const specialty = (i, parentExpression, selectable) => ({
    id: "artistic-specialization.test.s" + i, name: "Specialization " + i,
    kind: "artistic-specialization", parentExpression, selectable,
    progression: selectable ? [{ bardLevel: 3, description: "Initial specialty" },
        { bardLevel: 6, description: "Improved specialty" }] : [],
    rulesStatus: selectable ? "selected-for-playtest" : "design-pending"
});
add(specialty(0, expression(1).id, true));
const specialtyFeatureId = "artistic-specialization-feature.test.linked";
add({ id: specialtyFeatureId, kind: "artistic-specialization-feature", name: "Authored specialty feature",
    parentSpecialization: specialty(0).id, minimumBardLevel: 6, description: "Authoritative feature content." });
records.get(specialty(0).id).progression[1].featureIds = [specialtyFeatureId];
add(specialty(1, expression(1).id, false));
add(specialty(2, expression(2).id, true));
add(specialty(3, expression(1).id, true)); // unreferenced: not in directory
records.get(expression(1).id).specializationIds = [0,1,2].map(i => specialty(i).id);
await open(expression(1).id);
await wait(() => mount.querySelector('[data-option-id="' + specialty(1).id + '"]'));
assert.ok(mount.querySelector('[data-option-id="' + specialty(0).id + '"]'));
assert.match(mount.querySelector('[data-option-id="' + specialty(1).id + '"]').textContent, /Not selectable/);
assert.equal(mount.querySelector('[data-option-id="' + specialty(2).id + '"]'), null);
assert.equal(mount.querySelector('[data-option-id="' + specialty(3).id + '"]'), null);
assert.equal(reads.some(read => read.detail === specialty(3).id), false, "Unreferenced Specialization must not be hydrated");
assert.match(mount.textContent, /Some referenced options are unavailable/);
await open(specialty(0).id);
assert.equal(mount.querySelector("h2").textContent, specialty(0).name);
await wait(() => mount.querySelector('[data-option-navigation="ready"]'));
assert.deepEqual([...mount.querySelectorAll(".native-class-breadcrumbs li")].map(li => li.textContent),
    ["Bard", "Expression 1", specialty(0).name]);
assert.ok(mount.querySelector('.native-class-option-navigation a[href="/rules/' + bardId + '#native-class-progression"]'));
assert.equal(mount.querySelector('.native-class-option-navigation a[aria-current="page"]').textContent, specialty(0).name);
assert.deepEqual([...mount.querySelectorAll(".native-class-option-progression tbody th")].map(th => Number(th.textContent)), [3,6]);
assert.match(mount.textContent, /Improved specialty/);
await wait(() => mount.querySelector(".native-class-option-progression").textContent.includes("Authored specialty feature"));
assert.match(mount.querySelector(".native-class-linked-features").textContent, /Authoritative feature content/);
await open(specialtyFeatureId);
assert.equal(mount.querySelector("h2").textContent, "Authored specialty feature");
assert.ok(mount.querySelector('a[href="/rules/' + specialty(0).id + '"]'));
await open(specialty(0).id);
assert.ok(mount.querySelector('a[href="/rules/' + expression(1).id + '"]'));
await open(specialty(1).id);
assert.match(mount.textContent, /Not selectable/);
assert.match(mount.textContent, /No progression is currently published/);
assert.equal(mount.querySelector(".native-class-option-progression"), null);

// Publish an isolated next snapshot through the same interface, with no renderer change.
fingerprint = "b".repeat(64);
add({ ...expression(16), actionPresentations: [{id:"test-action",kind:"activity",name:"Example activity",actionType:"bonus",
    description:"Player-facing prose.",limitedUse:true,unresolvedReason:"Internal automation detail."}],
    features: [{ level: 11, name: "Revised ordinary feature", description: "Reclassified in the new snapshot." }] });
records.get(systemId).expressionIds = [...ids.slice(1), expression(16).id];
records.get(systemId).techniqueSelectionLevels = [10,14,18];
records.get(systemId).specializationProgressionLevels = [3,6];
records.get(systemId).description = "Selection opportunities require eligibility; exhausted milestones grant nothing.";
records.get(specialty(0).id).progression = [{ bardLevel: 7, description: "Revised specialty advancement", featureIds: [specialtyFeatureId] }];
records.get(specialtyFeatureId).minimumBardLevel = 7;
records.get(specialtyFeatureId).name = "Renamed feature from Core";
records.get(baseFeatureId).name = "Revised canonical base feature";
records.get(specialtyFeatureId).description = "Updated authored feature content.";
records.get(expression(1).id).specializationIds = [specialty(0).id];
records.delete(specialty(1).id);
records.delete(expression(0).id);
add({ ...technique(106), id: "artistic-technique.test.new", parentExpression: expression(16).id,
    description: "Changed mechanics", minimumBardLevel: 6, prerequisite: { minimumLevel: 2 } });
await assert.rejects(() => staleReader.resolve(expression(1).id));
await open(bardId);
await wait(() => mount.querySelector('[data-option-id="' + expression(16).id + '"]'));
assert.equal(mount.querySelector('[data-option-id="' + expression(0).id + '"]'), null);
await wait(() => mount.querySelector('[data-artistic-schedule="techniqueSelectionLevels"][data-level="10"]'));
mount.querySelector('.native-class-navigation a[href="#native-class-progression"]').click();
await wait(() => mount.querySelector(".native-class-feature-short").textContent === "Revised canonical base feature");
mount.querySelector('button[data-progression-view="artistic"]').click();
assert.equal(mount.querySelector(".native-class-artistic-progression").hidden, false);
assert.equal(mount.querySelector('[data-artistic-schedule="techniqueSelectionLevels"][data-level="10"]').textContent, "Scheduled");
assert.equal(mount.querySelector('[data-artistic-schedule="specializationProgressionLevels"][data-level="6"]').textContent, "Scheduled");
mount.querySelector('button[data-progression-view="all"]').click();
for (const level of [10,14,18]) assert.ok(mount.querySelector('.native-class-table tr[data-class-level="'+level+'"] [data-artistic-milestone="techniqueSelectionLevels"]'));
for (const level of [3,6]) assert.ok(mount.querySelector('.native-class-table tr[data-class-level="'+level+'"] [data-artistic-milestone="specializationProgressionLevels"]'));
assert.match(mount.querySelector(".native-class-scheduled-features").textContent, /10, 14, 18/);
assert.match(mount.querySelector(".native-class-scheduled-features").textContent, /exhausted milestones grant nothing/);
await open(expression(16).id);
assert.deepEqual([...mount.querySelectorAll(".native-class-option-progression tbody th")].map(th => Number(th.textContent)), [11]);
assert.match(mount.textContent, /Reclassified in the new snapshot/);
const activity = [...mount.querySelectorAll(".native-class-option-feature")].find(n=>n.textContent.includes("Example activity"));
assert.equal(activity.querySelector(".native-class-activity-action").textContent,"Minor action");
assert.match(activity.querySelector("details").textContent,/Internal automation detail/);
assert.equal(activity.querySelector("details").open,false);
assert.doesNotMatch(mount.textContent, /Ordinary improvement/);
await wait(() => mount.querySelector('[data-option-id="artistic-technique.test.new"]'));
row = mount.querySelector('[data-option-id="artistic-technique.test.new"]');
assert.match(row.textContent, /Level 6\+/);
row.querySelector("details").open = true;
await wait(() => row.textContent.includes("Changed mechanics"));
assert.match(row.textContent, /Prerequisites/);
await open(expression(1).id);
await wait(() => mount.querySelector('[data-option-id="' + specialty(0).id + '"]'));
assert.equal(mount.querySelector('[data-option-id="' + specialty(1).id + '"]'), null);
await open(specialty(0).id);
assert.deepEqual([...mount.querySelectorAll(".native-class-option-progression tbody th")].map(th => Number(th.textContent)), [7]);
assert.match(mount.textContent, /Revised specialty advancement/);
assert.doesNotMatch(mount.textContent, /Improved specialty/);
await wait(() => mount.querySelector(".native-class-option-progression").textContent.includes("Renamed feature from Core"));
assert.match(mount.querySelector(".native-class-linked-features").textContent, /Updated authored feature content/);
assert.doesNotMatch(mount.textContent, /Authoritative feature content/);
// Reject an incorrectly owned independent feature rather than linking to it.
records.get(specialtyFeatureId).parentSpecialization = specialty(2).id;
fingerprint = "d".repeat(64);
await open(specialty(0).id);
await wait(() => mount.textContent.includes("Feature reference unavailable: " + specialtyFeatureId));
assert.equal(mount.querySelector('.native-class-option-progression a[href="/rules/' + specialtyFeatureId + '"]'), null);
records.get(specialtyFeatureId).parentSpecialization = specialty(0).id;
fingerprint = "e".repeat(64);
// Only an advertised capability activates calculated references, and every
// input change sends a new pinned read. The consumer does not compute results.
assert.equal(reads.some(read => read.preview), false);
await open(expression(16).id, true);
await wait(() => mount.textContent.includes("Result from API for 2"));
const preview = mount.querySelector(".native-class-calculated-reference");
assert.ok(preview.matches(".native-class-option-reference > .native-class-calculated-reference"));
assert.ok(preview.compareDocumentPosition(
    [...mount.querySelectorAll(".native-class-option-rules")].find(n=>n.textContent.includes("Activities and effects"))) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
const control = preview.querySelector('input[data-preview-input="level"]');
assert.equal(document.getElementById(control.getAttribute("aria-labelledby")).textContent,"Example level");
const locked=preview.querySelector('[data-preview-input="technique"]');
assert.equal(locked.disabled,true);
assert.match(document.getElementById(locked.getAttribute("aria-describedby")).textContent,/Bard level 9/);
control.value = "9";
control.dispatchEvent(new Event("change", { bubbles: true }));
assert.equal(preview.querySelector(".native-class-preview-results").hidden, true);
assert.match(preview.querySelector("[role=status]").textContent,/Recalculating/);
assert.equal(locked.disabled,true);
assert.equal(locked.closest("label").querySelector(".native-class-preview-control-pending").hidden,false);
await wait(() => preview.textContent.includes("Result from API for 9"));
assert.equal(preview.querySelector(".native-class-preview-results").hidden, false);
assert.equal(preview.querySelector('[data-preview-input="technique"]').disabled,false);
for(const checked of [true,false]){
    const techniqueControl=preview.querySelector('[data-preview-input="technique"]');
    techniqueControl.focus();
    techniqueControl.click();
    assert.equal(document.activeElement,techniqueControl);
    assert.equal(techniqueControl.getAttribute("aria-disabled"),"true");
    await wait(()=>preview.querySelector('[data-preview-input="technique"]')!==techniqueControl &&
        preview.getAttribute("aria-busy")===null);
    const returned=preview.querySelector('[data-preview-input="technique"]');
    assert.equal(returned.checked,checked);
    assert.equal(returned.disabled,false);
    assert.equal(document.activeElement,returned);
}
assert.ok(reads.some(read => read.preview === expression(16).id && read.inputs.level === 9));
assert.match(preview.textContent, /Current authored output/);
assert.match(preview.querySelector(".native-class-preview-card").textContent, /Magnitude from API 9/);
assert.equal(preview.querySelector("meter").getAttribute("value"), "9");
assert.equal(preview.querySelector("meter").getAttribute("max"), "20");
assert.doesNotMatch(preview.textContent, /Magnitude from API 2/);
assert.ok(preview.querySelector('.native-class-progression-chart circle[data-level="9"][data-value="10"]'));
assert.equal(preview.querySelector(".native-class-preview-size").getAttribute("data-geometry-eligible"), "true");
const advanced = preview.querySelector("details[data-preview-group]");
assert.equal(advanced.open,true, "Choice controls default to visible");
const choice = advanced.querySelector("select");
choice.value = "8";
choice.dispatchEvent(new Event("change", { bubbles: true }));
await wait(() => reads.some(read => read.preview === expression(16).id && read.inputs.batchFlavor === 8));
await wait(() => preview.querySelector("select").value === "8" && preview.getAttribute("aria-busy") === null);
assert.equal(preview.querySelector("details[data-preview-group]").open, true);
fingerprint = "c".repeat(64);
const staleControl = preview.querySelector('input[data-preview-input="level"]');
staleControl.value = "10";
staleControl.dispatchEvent(new Event("change", { bubbles: true }));
await wait(() => preview.textContent.includes("Calculated reference unavailable"));
assert.doesNotMatch(preview.textContent, /Result from API for 9/);
await open(expression(16).id, true);
await wait(() => mount.textContent.includes("Result from API for 2"));
await open(expression(1).id, true);
await wait(() => reads.some(read => read.preview === expression(1).id));
await wait(() => mount.querySelector(".native-class-calculated-reference")?.getAttribute("aria-busy") === null);
assert.equal(mount.querySelector(".native-class-calculated-reference").hidden, true, "Unsupported preview is not an error");
assert.doesNotMatch(mount.textContent, /Calculated reference unavailable/);
await open(specialty(0).id, true);
await wait(() => mount.textContent.includes("Result from API for 2"));
assert.ok(mount.querySelector(".native-class-progression-chart"));
const summaryIds = ["class-feature.bard.bardic-inspiration-level-1","class-feature.bard.restorative-expression","class-feature.bard.spellcasting"];
summaryIds.forEach((id,i)=>{
    records.get(bardId).definition.progression[i===1?1:0].featureGrants.push(id);
    add({id,kind:"class-feature",parentClass:bardId,name:"Canonical overview feature "+i,definition:{description:"Current source description "+i}});
});
await open(bardId,true);
await wait(() => mount.querySelectorAll(".native-class-overview-feature:not([hidden])").length===3);
assert.match(mount.querySelector(".native-class-overview-features").textContent,/Current source description 2/);
mount.querySelector('.native-class-navigation a[href="#native-class-progression"]').click();
mount.querySelector('button[data-progression-view="artistic"]').click();
await wait(()=> [...mount.querySelectorAll(".native-class-calculated-reference caption")].some(n=>n.textContent==="Artistic resources and advancement"));
const mergedTable=mount.querySelector(".native-class-calculated-reference table");
assert.deepEqual([...mergedTable.querySelectorAll("thead th")].map(n=>n.textContent),
    ["Bard level","Authored die","Specialization progression","Technique selection opportunities"]);
assert.equal([...mergedTable.querySelectorAll("tbody tr")][13].textContent,"14Returned die 14—Scheduled");
assert.equal(mount.querySelector('[aria-label="Artistic advancement schedule"]').hidden,true);
mount.querySelector('.native-class-navigation a[href="#native-class-features"]').click();
await wait(() => mount.querySelector(".native-class-feature-index").textContent.includes("Canonical overview feature 1"));
const indexLink=mount.querySelector('.native-class-feature-index a[href="#native-class-feature-'+summaryIds[1]+'"]');
assert.ok(indexLink);
indexLink.click();
assert.equal(mount.querySelector("#native-class-features-level-2").open,true);
// Native feature IDs contain literal periods, not CSS class separators.
const featureCard = document.getElementById("native-class-feature-"+summaryIds[1]);
assert.ok(featureCard && mount.contains(featureCard));
await wait(()=>featureCard.textContent.includes("Current source description 1"));
assert.equal(featureCard.open,true);
add({id:"artistic-expression.test.batch",kind:"artistic-expression",name:"Batch fixture",parentClass:bardId,description:"Batch from Core"});
await open("artistic-expression.test.batch",true);
await wait(()=>mount.querySelectorAll(".native-class-prepared-batch .native-class-portion").length===2);
assert.equal(mount.querySelectorAll(".native-class-prepared-batch svg").length,2);
assert.equal(mount.querySelectorAll(".native-class-prepared-batch select").length,2);
const portion=mount.querySelector('.native-class-prepared-batch select[data-preview-input="portion0"]');
assert.equal(portion.value,"37");
portion.focus();
portion.value="83";
portion.dispatchEvent(new Event("change",{bubbles:true}));
assert.equal(document.activeElement,portion);
assert.equal(portion.getAttribute("aria-disabled"),"true");
await wait(()=>mount.querySelector(".native-class-prepared-batch .native-class-portion dl")?.textContent.includes("Bitter"));
assert.ok(reads.some(r=>r.preview==="artistic-expression.test.batch"&&r.inputs.portion0===83&&r.inputs.portion1===83));
assert.equal(document.activeElement,mount.querySelector('.native-class-prepared-batch select[data-preview-input="portion0"]'));
assert.equal(document.activeElement.disabled,false);
// The V14 mapping is shared by directory cards and detail headings.
const knownOptions = [
    ["cooking","pot"],["painting","art"],["singing","mic"]
];
for(const [slug,symbol] of knownOptions) {
    const id="artistic-expression.bard."+slug;
    add({...expression(0),id,name:slug});
    records.get(systemId).expressionIds.push(id);
}
await open(bardId);
await wait(()=>mount.querySelector('[data-option-id="artistic-expression.bard.cooking"]'));
for(const [slug,symbol] of knownOptions) {
    const id="artistic-expression.bard."+slug;
    assert.ok(mount.querySelector('[data-option-id="'+id+'"] .symbol-'+symbol));
}
for(const [slug,symbol] of knownOptions){
    await open("artistic-expression.bard."+slug);
    assert.ok(mount.querySelector("h2 .symbol-"+symbol));
}
add({id:"artistic-specialization.bard.cubism",kind:"artistic-specialization",name:"Cubism",
    parentExpression:"artistic-expression.bard.painting",minimumBardLevel:3,description:"Authored"});
await open("artistic-specialization.bard.cubism");
assert.ok(mount.querySelector("h2 .symbol-cube"));
await open(expression(1).id);
assert.ok(mount.querySelector("h2 .symbol-reference"),"Unknown option has neutral icon");
// Additive reference presentation fields are consumed without inferring
// activity membership from the title or calculating availability in the Wiki.
add({id:"artistic-expression.test.presentation",kind:"artistic-expression",name:"Presentation fixture",parentClass:bardId,
    description:"Authored expression",actionPresentations:[
        {id:"test-shared",name:"Authored shared activity",description:"Authoritative activity prose",actionType:"action"},
        {id:"other",name:"Other activity",description:"Standalone fallback",actionType:"other"}
    ]});
await open("artistic-expression.test.presentation",true);
await wait(()=>mount.querySelector(".native-class-reference-availability"));
assert.equal(mount.querySelector(".native-class-reference-availability").textContent,"Available at Example level 7.");
assert.equal(mount.querySelector(".native-class-reference-future").open,false);
assert.equal(mount.querySelector('[data-reference-activity="test-shared"]').hidden,false);
const presentationLevel=mount.querySelector('[data-preview-input="level"]');
presentationLevel.value="7";
presentationLevel.dispatchEvent(new Event("change",{bubbles:true}));
await wait(()=>mount.querySelector('[data-reference-activity="test-shared"]').hidden);
assert.equal(mount.querySelector(".native-class-reference-availability"),null);
assert.match(mount.querySelector(".native-class-preview-card").textContent,/Authoritative activity prose.*Returned 7/s);
assert.doesNotMatch(mount.querySelector(".native-class-preview-card").textContent,/Duplicated prose/);
assert.equal(mount.querySelector('[data-reference-activity="other"]').hidden,false);
const exact=mount.querySelector(".native-class-reference-table-detail");
assert.equal(exact.open,false);
assert.match(exact.textContent,/Exact data: Exact fixture presets/);
exact.open=true;
const nextLevel=mount.querySelector('[data-preview-input="level"]');
nextLevel.value="8";nextLevel.dispatchEvent(new Event("change",{bubbles:true}));
await wait(()=>mount.querySelector(".native-class-preview-card")?.textContent.includes("Returned 8"));
assert.equal(mount.querySelector(".native-class-reference-table-detail").open,true);
console.log("V13 class reference: authoritative-interface fixture, nested ownership, pagination, stale snapshot, add/remove and description update OK");
dom.window.close();
