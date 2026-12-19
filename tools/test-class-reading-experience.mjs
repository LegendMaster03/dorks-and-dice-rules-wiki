// DOM-level integration fixture for class reading, linked features, and return
// navigation, with simulated Core responses.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

// Real native content shapes, including the corrected repeated grant schedule.
const fixture = JSON.parse(await readFile(new URL("./fixtures/native-class-reading.json", import.meta.url)));
const records = Object.values(fixture).filter(record => record.id);
records.push(...fixture["features/classes/warlock/features.json"].classFeatures);
records.push({ id: "rule.general-feat-progression", name: "General Feat Progression", kind: "ruleChapter",
    definition: { maximumCharacterLevel: 20, segments: [{ interval: 4, opportunities: 4 },
        { interval: 3, opportunities: 1 }] } });
const fingerprint = "a".repeat(64);
const dom = new JSDOM('<main id="tool-root" data-tool-context-url="/context"></main>', {
    url: "https://site.test/tools/rules-wiki/rules/class.warlock?q=Warlock", pretendToBeVisual: true
});
for (const key of ["window", "document", "Element", "HTMLElement", "Node", "Event", "KeyboardEvent"])
    globalThis[key] = dom.window[key];
window.dorksAndDiceToolHost = { setContentLayout() {} };
const reads = [];
globalThis.fetch = async (url, options = {}) => {
    let body;
    if (url === "/context") body = { apiBaseUrl: "/host/api", toolBasePath: "/tools/rules-wiki",
        toolRoute: "/rules/class.warlock", siteMode: "dorks-and-dice" };
    else if (url === "/host/api/session") body = { user: { displayName: "Tester" }, globalRoles: ["Owner"] };
    else {
        const op = String(url).split("/").at(-1);
        const args = JSON.parse(options.body).arguments;
        if (op === "getNativeRulesets") body = { rulesets: [{ id: "first-party-001", entityCount: records.length, fingerprint, capabilities: { read: true, write: false } }] };
        else if (op === "searchNativeRules") {
            const filters = args[1];
            const found = records.filter(record => (!filters.category || record.kind === filters.category)
                && (!filters.q || JSON.stringify(record).toLowerCase().includes(filters.q.toLowerCase())));
            body = { rulesetId: args[0], fingerprint, total: found.length,
                offset: filters.offset, limit: filters.limit,
                categoryFacets: [...new Set(records.map(r => r.kind))].map(kind => ({kind, count: records.filter(r => r.kind === kind).length})),
                rules: found.slice(filters.offset, filters.offset + filters.limit).map(({ id, name, kind }) => ({ id, name, kind })) };
        } else if (op === "getNativeRule") {
            reads.push(args[1]);
            const record = records.find(record => record.id === args[1]);
            assert.ok(record, `Unexpected native lookup: ${args[1]}`);
            body = { rulesetId: args[0], fingerprint, rule: { id: record.id, name: record.name,
                kind: record.kind, definition: record } };
        } else throw new Error(`Unexpected operation: ${op}`);
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
};
const wait = async predicate => {
    for (let i = 0; i < 150; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail("Class reading UI did not settle: " + document.getElementById("tool-root").textContent.slice(0, 500));
};
await import("../src/RulesWiki.Web/wwwroot/app.js");
await wait(() => document.querySelector(".native-class-option-overview"));
const root = document.querySelector(".native-class-reference");
await wait(() => root.querySelector('[data-general-feat-progression="true"]'));
const generalFeats = root.querySelector('[data-general-feat-progression="true"]');
assert.ok(generalFeats?.closest("#native-class-progression"), "Shared feats are a separate Advancement reference");
assert.equal(generalFeats.closest("table"), null);
assert.match(generalFeats.textContent, /Total character levels: 4, 8, 12, 16, 19/);
assert.match(generalFeats.textContent, /not in addition/);
assert.match(generalFeats.querySelector("a").getAttribute("href"), /rule.general-feat-progression$/);

const systems = [...root.querySelectorAll(".native-class-customization-system")];
const patron = systems.find(system => system.querySelector("summary strong").textContent === "Patron");
assert.equal(patron.querySelectorAll("input, select, .native-class-customization-option-detail").length, 0);
assert.equal(patron.querySelector(".native-class-rule-link").getAttribute("href"), "/tools/rules-wiki/rules/patron.warlock.fiend");
const pact = systems.find(system => system.querySelector("summary strong").textContent === "Pact");
pact.querySelector("summary").click();
await wait(() => pact.querySelectorAll(".native-class-customization-option-detail").length === 4);
assert.equal(pact.querySelectorAll("input, select").length, 0);
assert.equal(pact.querySelectorAll(".native-class-choice-directory .native-class-option-overview").length, 4);
assert.equal(pact.querySelectorAll(".native-class-directory-summary").length,4,"Pact cards use complete prose instead of clipping");
assert.equal(pact.querySelectorAll(".native-class-customization-option-detail > summary .native-class-option-meta").length,0);
assert.match(pact.querySelector(".native-class-customization-option-detail > summary").textContent,/Quick rules: /);
assert.ok(pact.querySelector('[data-option-id="pact.warlock.blade"] .symbol-sword'));
assert.ok(pact.querySelector('[data-option-id="pact.warlock.chain"] .symbol-chain'));
assert.ok(pact.querySelector('[data-option-id="pact.warlock.tome"] .symbol-book'));
assert.ok(pact.querySelector('[data-option-id="pact.warlock.talisman"] .symbol-pendant'));
const blade = pact.querySelector('[data-option-id="pact.warlock.blade"]');
blade.querySelector("summary").click();
await wait(() => blade.querySelector(".native-class-option-improvement"));
assert.match(blade.querySelector(".native-class-option-improvement").textContent, /Level 5.*two Pact-weapon attacks/s);
assert.equal(blade.querySelector(".native-class-option-improvement").closest(".native-class-technical-details"), null);
assert.equal(blade.querySelector("h5")?.textContent, "Level 5 · Deepened Pact", "Do not repeat the option title in its body");

// Dispatch a genuine bubbling click through the mounted shell, not a callback stub.
let escapedFragments = 0;
document.addEventListener("click", event => {
    if (event.target.closest('a[href^="#native-class-"]')) escapedFragments++;
});
const featureLink = root.querySelector('a[href="#native-class-feature-class-feature.warlock.contact-patron"]');
featureLink.click();
await wait(() => root.querySelector('[id="native-class-feature-class-feature.warlock.contact-patron"] p')?.textContent.includes("Contact Other Plane"));
assert.equal(document.querySelector(".native-class-reference"), root, "Navigation must retain the mounted class");
assert.equal(escapedFragments, 0, "Fragment navigation must not reach the host route handler");
assert.equal(root.querySelector('[aria-label="Focus class level"]'), null);
assert.equal(root.querySelector(".native-class-table tr.is-selected").getAttribute("data-class-level"), "9");
assert.equal(pact.open, true);
assert.equal(blade.querySelector("details").open, true);
const asiLink = root.querySelector('a[href="#native-class-feature-class-feature.warlock.ability-score-improvement-level-8"]');
asiLink.click();
assert.equal(root.querySelector(".native-class-table tr.is-selected").getAttribute("data-class-level"), "8");
window.history.back();
await wait(() => window.location.hash.endsWith("contact-patron")
    && root.querySelector(".native-class-table tr.is-selected")?.getAttribute("data-class-level") === "9");
assert.equal(document.querySelector(".native-class-reference"), root, "History must retain the mounted class");
const headerFor = name => [...root.querySelectorAll(".native-class-table thead th")].find(header => header.textContent === name);
assert.equal(headerFor("Invocations").hidden, false);
for (const name of ["Cantrips", "Spells known", "Pact slots", "Slot level"]) assert.equal(headerFor(name).hidden, true);
root.querySelector('button[data-progression-view="magic"]').click();
assert.equal(headerFor("Invocations").hidden, true);
for (const name of ["Cantrips", "Spells known", "Pact slots", "Slot level"]) assert.equal(headerFor(name).hidden, false);
root.querySelector('button[data-progression-view="all"]').click();
for (const name of ["Invocations", "Cantrips", "Spells known", "Pact slots", "Slot level"]) assert.equal(headerFor(name).hidden, false);
assert.deepEqual([...root.querySelectorAll(".native-class-table tbody tr")]
    .filter(row => row.textContent.includes("Ability Score Improvement")).map(row => Number(row.getAttribute("data-class-level"))), [4, 8, 12, 16, 19]);
const levelText = level => root.querySelector(`.native-class-table tbody tr[data-class-level="${level}"]`).textContent;
assert.match(levelText(6), /Dark One's Own Luck \(Fiend\)/);
assert.match(levelText(7), /Fiend spell grants.*Damage Reduction increases to 2/s);
assert.match(levelText(14), /Hurl Through Hell \(Fiend\)/);
assert.match(levelText(20), /Energy Resistance increases to 10/);
assert.equal(root.querySelector('.native-class-table tr[data-class-level="6"] a.native-class-related-feature').getAttribute("href"),
    "/tools/rules-wiki/rules/patron.warlock.fiend");
assert.match(root.querySelector('[id="native-class-features-level-6"]').textContent, /Dark One's Own Luck/);
assert.match(root.textContent, /Cantrip totals exclude automatic Eldritch Blast and Pact grants/);

// Compact section navigation uses the same fragment routing and keeps the class mounted.
const sectionSelect = root.querySelector(".wiki-mobile-section-select");
sectionSelect.value = "native-class-progression";
sectionSelect.dispatchEvent(new Event("change", { bubbles: true }));
assert.equal(document.querySelector(".native-class-reference"), root);
assert.equal(root.querySelector('.native-class-navigation a[aria-current="location"]')?.textContent, "Advancement");
const readerKey = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
root.dispatchEvent(readerKey);
assert.equal(readerKey.defaultPrevented, false, "Reader scrolling must not be captured by result navigation");

// Returning from an independent rule remounts the class in the hosted shell.
// Restore deferred catalogs and their filters, not just the URL fragment.
const invocationSystem = systems.find(system => system.querySelector("summary strong").textContent === "Invocations");
invocationSystem.querySelector("summary").click();
await wait(() => invocationSystem.querySelector("input"));
// Published prerequisite data must expose every Talisman elective, without
// including generic options or sharing charges with the intrinsic Pact.
const pactRequirement = invocationSystem.querySelector('[aria-label="Filter Invocations by required Pact"]');
assert.ok([...pactRequirement.options].some(option => option.value === "pact.warlock.talisman"));
pactRequirement.value = "pact.warlock.talisman";
pactRequirement.dispatchEvent(new Event("change", { bubbles: true }));
const shownInvocations = () => [...invocationSystem.querySelectorAll("[data-option-id]")]
    .filter(row => !row.hidden).map(row => row.getAttribute("data-option-id"));
assert.deepEqual(shownInvocations().sort(), ["invocation.bond-of-the-talisman", "invocation.protection-of-the-talisman", "invocation.rebuke-of-the-talisman"]);
const availableLevel = invocationSystem.querySelector('[aria-label="Show Invocations options by documented class level"]');
availableLevel.value = "7";
availableLevel.dispatchEvent(new Event("change", { bubbles: true }));
assert.deepEqual(shownInvocations().sort(), ["invocation.protection-of-the-talisman", "invocation.rebuke-of-the-talisman"]);
availableLevel.value = "1";
availableLevel.dispatchEvent(new Event("change", { bubbles: true }));
assert.deepEqual(shownInvocations(), ["invocation.rebuke-of-the-talisman"]);
pactRequirement.value = "";
pactRequirement.dispatchEvent(new Event("change", { bubbles: true }));
availableLevel.value = "";
availableLevel.dispatchEvent(new Event("change", { bubbles: true }));
const invocationSearch = invocationSystem.querySelector("input");
invocationSearch.value = "NoSuchInvocation";
invocationSearch.dispatchEvent(new Event("input", { bubbles: true }));
assert.equal(shownInvocations().length, 0);
assert.match(invocationSystem.querySelector(".wiki-option-empty").textContent, /No Invocations match/);
[...invocationSystem.querySelectorAll("button")].find(button => button.textContent === "Clear filters").click();
assert.equal(invocationSearch.value, "");
assert.equal(invocationSystem.querySelector(".wiki-option-empty").hidden, true);
assert.equal(shownInvocations().length, Math.min(12, records.filter(record => record.kind === "invocation").length));
invocationSearch.value = "Devouring";
invocationSearch.dispatchEvent(new Event("input", { bubbles: true }));
const pane = root.closest(".rules-core-library-detail");
pane.scrollTop = 420;
const fullReference = patron.querySelector(".native-class-rule-link");
// Prevent jsdom's external document navigation after the real capture handler.
fullReference.addEventListener("click", event => event.preventDefault());
fullReference.click();
const stored = JSON.parse(window.sessionStorage.getItem("rulesWikiClassReturn"));
assert.ok(stored.details.includes("pact.warlock.blade"));
const { renderNativeClass } = await import("../src/RulesWiki.Web/wwwroot/native-class-detail.js");
const { renderNativeValue } = await import("../src/RulesWiki.Web/wwwroot/native-rule-detail.js");
const rage = JSON.parse(await readFile(new URL("./fixtures/native-rage.json", import.meta.url)));
const mechanicalClass = renderNativeClass({ id: "class.barbarian", name: "Barbarian", kind: "class",
    definition: { progression: [{ level: 1, featureGrants: [rage.id] }] } }, {
    renderValue: renderNativeValue, getRule: async () => ({ rule: { ...rage, definition: rage } })
});
document.body.append(mechanicalClass);
mechanicalClass.querySelector(".native-class-feature > summary").click();
await wait(() => mechanicalClass.querySelector(".native-class-feature-content dl"));
const mechanicsTerm = [...mechanicalClass.querySelectorAll("dt")].find(term => term.textContent === "Mechanics");
assert.ok(mechanicsTerm);
assert.equal(mechanicsTerm.closest(".native-class-technical-details"), null,
    "Actual feature mechanics must not be hidden with source/status metadata");
const returned = renderNativeClass(records.find(record => record.id === "class.warlock"), {
    renderValue: renderNativeValue, catalogFingerprint: fingerprint,
    getRule: async id => {
        const record = records.find(record => record.id === id);
        return { fingerprint, rule: { id, name: record.name, kind: record.kind, definition: record } };
    },
    searchRules: async ({ category }) => {
        const found = records.filter(record => record.kind === category);
        return { fingerprint, total: found.length, rules: found };
    }
});
const returnPane = document.createElement("section");
returnPane.className = "rules-core-library-detail";
returnPane.append(returned);
document.body.append(returnPane);
await wait(() => returned.querySelector('[aria-label="Filter Invocations options by name"]')?.value === "Devouring"
    && returned.querySelector('[data-option-id="pact.warlock.blade"] > details')?.open);
assert.equal(returned.querySelector('[aria-label="Focus class level"]'), null);
assert.equal(returned.querySelector('[id="native-class-feature-class-feature.warlock.contact-patron"]').open, true);
assert.equal(window.sessionStorage.getItem("rulesWikiClassReturn"), null, "Return state is consumed, not a persistent character configuration");
await wait(() => returnPane.scrollTop === 420);
// Leave again while the deferred Invocation catalog is still loading.
window.sessionStorage.setItem("rulesWikiClassReturn", JSON.stringify(stored));
let finishInvocations;
const delayedInvocationPage = new Promise(resolve => { finishInvocations = resolve; });
const earlyReturn = renderNativeClass(records.find(record => record.id === "class.warlock"), {
    renderValue: renderNativeValue, catalogFingerprint: fingerprint,
    getRule: async id => {
        const record = records.find(record => record.id === id);
        return { fingerprint, rule: { id, name: record.name, kind: record.kind, definition: record } };
    },
    searchRules: async ({ category }) => {
        if (category === "invocation") return delayedInvocationPage;
        const found = records.filter(record => record.kind === category);
        return { fingerprint, total: found.length, rules: found };
    }
});
document.body.append(earlyReturn);
await wait(() => earlyReturn.querySelector(".native-class-option-overview .native-class-rule-link"));
assert.equal(earlyReturn.querySelector('[aria-label="Filter Invocations options by name"]'), null);
const earlyLink = earlyReturn.querySelector(".native-class-option-overview .native-class-rule-link");
earlyLink.addEventListener("click", event => event.preventDefault());
earlyLink.click();
const earlyState = JSON.parse(window.sessionStorage.getItem("rulesWikiClassReturn"));
assert.equal(earlyState.controls["2:Filter Invocations options by name"].value, "Devouring");
assert.ok(earlyState.details.includes("pact.warlock.blade"));
const invocationRecords = records.filter(record => record.kind === "invocation");
finishInvocations({ fingerprint, total: invocationRecords.length, rules: invocationRecords });
await wait(() => earlyReturn.querySelector('[aria-label="Filter Invocations options by name"]')?.value === "Devouring");
// Malformed or stale reading state must never prevent the class from rendering.
window.sessionStorage.setItem("rulesWikiClassReturn", JSON.stringify({ ...stored, systems: {} }));
assert.doesNotThrow(() => renderNativeClass(records.find(record => record.id === "class.warlock"), { renderValue: renderNativeValue }));
window.sessionStorage.removeItem("rulesWikiClassReturn");

// Direct routes use the same presentation as embedded options, including nesting.
const { renderNativeDetail } = await import("../src/RulesWiki.Web/wwwroot/native-rule-detail.js");
window.sessionStorage.setItem("rulesWikiClassReturn", JSON.stringify(stored));
const contextDetail = document.createElement("div");
const contextRecord = records.find(record => record.kind === "patron");
renderNativeDetail(contextDetail, { rulesetId: "first-party-001", fingerprint,
    rule: { ...contextRecord, definition: contextRecord } }, () => {});
assert.equal(contextDetail.querySelector(".wiki-context-back")?.textContent, "Back to Warlock");
assert.ok(contextDetail.querySelector(".wiki-context-back").getAttribute("href").includes("/rules/class.warlock"));
window.sessionStorage.removeItem("rulesWikiClassReturn");
for (const record of records.filter(record => ["patron", "pact", "invocation"].includes(record.kind))) {
    const container = document.createElement("div");
    renderNativeDetail(container, { rulesetId: "first-party-001", fingerprint,
        rule: { id: record.id, name: record.name, kind: record.kind, definition: record } }, () => {});
    assert.equal(container.querySelector("h2").textContent, record.name);
    assert.equal(container.querySelectorAll("h2").length, 1);
    assert.ok(container.querySelector(".native-class-option-reference"));
    if (record.kind === "patron") {
        assert.equal(container.querySelectorAll(".native-class-option-feature").length, record.features.length);
        assert.equal(container.querySelectorAll(".native-class-option-spells tbody tr").length, record.spellAccess.grants.length);
    }
    if (record.kind === "pact") assert.equal([...container.querySelectorAll(".native-class-option-improvement p")]
        .map(paragraph => paragraph.textContent).join("\n\n"), record.deepenedAtLevel5);
    if (record.id === "pact.warlock.talisman") {
        const paragraphs = [...container.querySelectorAll(".native-class-option-description")].map(p => p.textContent);
        assert.ok(paragraphs.some(text => text.startsWith("Untrained Guidance:")));
        assert.ok(paragraphs.some(text => text.startsWith("Fortunate Correction:")));
    }
    if (record.id === "invocation.investment-of-the-chain-master") {
        assert.match(container.textContent, /Necrotic, Psychic, or Radiant/);
        assert.match(container.textContent, /preserving superior base speed/);
    }
    if (record.id === "invocation.agonizing-blast") {
        assert.match(container.querySelector(".native-class-option-facts").textContent, /Cantrip prerequisite.*deals damage/s);
    }
    if (record.kind === "patron") {
        const spells = container.querySelector(".native-class-option-spells").parentElement;
        assert.match(spells.querySelector("p").textContent, /restore that choice for another eligible spell/);
        assert.match(container.querySelectorAll(".native-class-option-feature")[2].textContent, /twentieth subsequent turn start/);
        assert.ok(container.querySelectorAll(".native-class-option-feature")[2].querySelectorAll("p").length >= 4);
    }
}
console.log("Hosted class reading: compact catalogs, Pact rules, shared direct routes, repeated grants, resource columns, real click propagation and Back history passed.");
dom.window.close();
