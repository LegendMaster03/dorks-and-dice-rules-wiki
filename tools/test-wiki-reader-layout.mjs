// Exercise computed geometry in a real browser; jsdom does not perform CSS layout.
// The fixture mirrors the Wiki's shell and pane classes without requiring Site tickets.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { renderClassReferencePreview } from "../src/RulesWiki.Web/wwwroot/native-class-reference-preview.js";
import { bindNativeClassStickyInset } from "../src/RulesWiki.Web/wwwroot/native-class-navigation.js";

const candidates = process.env.CHROME_BIN ? [process.env.CHROME_BIN] :
    ["google-chrome", "chromium", "chromium-browser"];
const chrome = candidates.find(command => spawnSync(command, ["--version"], { encoding: "utf8" }).status === 0);
assert.ok(chrome, "A Chromium browser is required for computed layout regression tests.");

const stylesheetRoot = new URL("../src/RulesWiki.Web/wwwroot/", import.meta.url);
const styles = ["rules-core.css", "rules-core-detail.css", "rules-wiki-shell.css",
    "rules-reference-browser-phase1.css", "wiki-experience.css", "native-class-detail.css"]
    .map(name => readFileSync(new URL(name, stylesheetRoot), "utf8")).join("\n");
// Generate the exact production preview markup (not a separate hand-built
// imitation) with synthetic Core values, then measure it in Chromium.
const dom = new JSDOM('<div class="native-class-reference"></div>', {pretendToBeVisual:true});
globalThis.document = dom.window.document;
const previewHost = document.querySelector(".native-class-reference");
const flavors = [{value:37,label:"Sweet"},{value:83,label:"Sour"}];
const batch = {
    title:"Batch",description:"Core supplied reference",facts:[],tables:[],
    controls:Array.from({length:10},(_,i)=>({key:"portion"+i,label:"Portion "+(i+1),kind:"choice",
        value:flavors[i%2].value,options:flavors,group:"Individual portion flavors"})),
    groups:[{title:"Magical flavors",cards:flavors.map(o=>({title:o.label,facts:o.label==="Sour"?["d6","d8","d10","d12"].map(value=>({label:"Additional acid damage per qualifying weapon hit",value})):[{label:"Effect",value:"Reference effect"}]}))},
        {title:"Hypothetical prepared batch",cards:Array.from({length:10},(_,i)=>({title:"Portion "+(i+1),
            facts:[{label:"Flavor",value:flavors[i%2].label}]}))}]
};
const geometry = {
    title:"Manifestation",description:"Core supplied geometry",facts:[{label:"Available capacity",value:"110 ft²"}],
    controls:[{key:"width",label:"Width",kind:"number",value:5,min:0.01,max:1000,step:0.01,group:"Advanced geometry"}],
    tables:[],sizeComparisons:[{title:"Relative envelopes",sizes:Array.from({length:6},(_,i)=>({
        label:"Size "+i,width:i+1,height:i+1,depth:i+1,unit:"ft",requiredCapacity:"7 ft²",
        geometryEligible:i<4,status:i<4?"capacity-eligible":"dimension-limit"}))}]
};
previewHost.append(renderClassReferencePreview({classReference:async()=>batch},"fixture.batch"),
    renderClassReferencePreview({classReference:async()=>geometry},"fixture.geometry"));
await new Promise(resolve=>setImmediate(resolve));
assert.equal(previewHost.querySelectorAll(".native-class-portion").length,10);
assert.equal(previewHost.querySelectorAll(".native-class-preview-size").length,6);
const previewMarkup = previewHost.outerHTML;
dom.window.close();

const fixture = `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
body { margin: 0; }
:root { --bs-body-bg: white; --bs-body-color: black; --bs-border-color: #ccc;
    --bs-tertiary-bg: #eee; --bs-secondary-bg: #ddd; }
.mt-3 { margin-top: 1rem; }
#site-header { height: 64px; }
${styles}
</style></head><body><div id="site-header"></div>
<div id="tool-root" class="rules-core-app wiki-experience" style="--wiki-host-offset:64px">
    <header class="rules-core-topbar rules-core-topbar-hosted" hidden aria-hidden="true">Local header</header>
    <nav class="wiki-ribbon"><select class="wiki-ruleset-selector"><option>Dorks &amp; Dice</option></select>
        <button>Wiki home</button><button>Characters</button><button>Search all rules</button></nav>
    <div class="rules-core-main mt-3" data-rules-view="library">
        <section class="rules-core-library-shell">
            <div class="rules-core-library-heading">Classes</div>
            <div class="rules-core-library-workspace has-selection">
                <section class="rules-core-library-index"><div class="rules-core-library-index-list">Warlock</div></section>
                <section class="rules-core-library-detail"><div class="rules-core-library-detail-loading">Loading reference…</div></section>
            </div>
        </section>
    </div>
</div><pre id="result"></pre><script>
const root = document.getElementById("tool-root");
const header = root.querySelector("header");
const nav = root.querySelector("nav");
const main = root.querySelector(".rules-core-main");
const workspace = root.querySelector(".rules-core-library-workspace");
const index = root.querySelector(".rules-core-library-index");
const detail = root.querySelector(".rules-core-library-detail");
const rect = el => el.getBoundingClientRect();
const check = (condition, message) => { if (!condition) throw Error(message); };
const near = (a, b, message) => check(Math.abs(a - b) <= 2, message + ": " + a + " vs " + b);
try {
    for (const hosted of [true, false]) {
        header.hidden = hosted;
        header.classList.toggle("rules-core-topbar-hosted", hosted);
        for (const dividerPresent of [false, true]) {
            workspace.querySelector(".wiki-pane-divider")?.remove();
            if (dividerPresent) {
                const divider = document.createElement("div");
                divider.className = "wiki-pane-divider";
                workspace.insertBefore(divider, detail);
            }
            for (const state of ["Loading reference…", "Warlock", "Select a rule", "Could not load reference"]) {
                detail.firstElementChild.textContent = state;
                near(rect(nav).top, hosted ? rect(root).top : rect(header).bottom, "Ribbon follows header");
                near(rect(main).top, rect(nav).bottom, "No gap between ribbon and reader");
                near(rect(main).bottom, rect(root).bottom, "Reader fills remaining viewport");
                near(rect(root).bottom, innerHeight, "Shell fits hosted viewport");
                near(rect(workspace).top, rect(main).top, "Workspace starts at reader top");
                near(rect(workspace).bottom, rect(main).bottom, "Workspace fills reader height");
                check(rect(detail).height > 100, "Detail retains usable height");
                if (innerWidth > 900) {
                    check(rect(index).width > 200, "Desktop index retains usable width");
                    check(rect(detail).width > 300, "Desktop detail retains usable width before and after divider");
                } else {
                    check(getComputedStyle(index).display === "none", "Compact selected view hides index");
                    check(rect(detail).width > 250, "Compact detail retains usable width");
                }
            }
        }
    }
    // Reproduce the actual shared scrollport with the version ribbon and
    // both class and standalone-option subwiki layouts. Test two ribbon
    // heights and verify the sidebar actually sticks below the ribbon.
    if (rect(detail).width > 810) {
        const bind = ${bindNativeClassStickyInset.toString()};
        for (const type of ["class","option"]) {
            for (const height of [43,78]) {
                detail.innerHTML = '<div class="rules-core-version-tabs" style="min-height:'+height+'px">View · Dorks &amp; Dice</div>'+
                    '<div class="rules-core-library-detail-body"><div class="native-class-reference '+(type==="option"?"native-class-option-workspace":"")+'">'+
                    '<div class="native-class-subwiki-layout"><nav class="native-class-navigation"><strong>Warlock</strong><a href="#pacts">Pacts</a></nav>'+
                    '<div class="native-class-subwiki-page" style="height:1800px">Rules content</div></div></div></div>';
                const controller=new AbortController();
                bind(detail,controller.signal);
                const sidebar=detail.querySelector(".native-class-navigation");
                const ribbon=detail.querySelector(".rules-core-version-tabs");
                detail.scrollTop=0;
                check(getComputedStyle(sidebar).position==="sticky","Wide class navigation is sticky");
                check(rect(sidebar).top>=rect(ribbon).bottom,"Initial navigation clears ribbon");
                detail.scrollTop=350;
                check(detail.scrollTop>300,"Reader actually scrolled");
                near(rect(sidebar).top,rect(ribbon).bottom+8,"Sticky "+type+" sidebar stops below "+height+"px ribbon");
                check(rect(sidebar).bottom<=rect(detail).bottom+2,"Sticky sidebar stays in reader");
                controller.abort();
            }
        }
        detail.scrollTop=0;
    }
    // The same two-axis scrollport must keep the header row and Level
    // column pinned even under hosted CSS and a narrow detail pane.
    detail.innerHTML = '<div class="rules-core-version-tabs">View</div>'+
        '<div class="rules-core-library-detail-body"><div class="native-class-reference">'+
        '<div class="native-class-table-scroll native-class-advancement-scroll" tabindex="0" role="region" aria-label="Class advancement table">'+
        '<table class="native-class-table"><thead><tr><th>Level</th>'+Array.from({length:12},(_,i)=>'<th style="min-width:8rem">Column '+i+'</th>').join('')+
        '</tr></thead><tbody>'+Array.from({length:30},(_,i)=>'<tr><th>'+(i+1)+'</th>'+Array.from({length:12},()=>'<td>Example value</td>').join('')+'</tr>').join('')+
        '</tbody></table></div></div></div>';
    const tableController=new AbortController();
    const bindTable = ${bindNativeClassStickyInset.toString()};
    bindTable(detail,tableController.signal);
    detail.scrollTop=0;
    const grid=detail.querySelector(".native-class-advancement-scroll");
    const heading=grid.querySelector("thead th");
    const corner=grid.querySelector("tbody tr th");
    const secondHeader=grid.querySelector("thead th:nth-child(2)");
    const secondCell=grid.querySelector("tbody tr td");
    const ribbon=detail.querySelector(".rules-core-version-tabs");
    check(grid.scrollHeight>grid.clientHeight,"Advancement grid has a vertical scrollport");
    check(grid.scrollWidth>grid.clientWidth,"Advancement grid has horizontal overflow");
    grid.focus();
    grid.scrollTop=300; grid.scrollLeft=250;
    check(grid.scrollTop>0 && grid.scrollLeft>0,"Advancement grid scrolls both axes");
    near(rect(heading).top,rect(grid).top+grid.clientTop,"Header sticks inside the table");
    check(rect(heading).top>=rect(ribbon).bottom,"Header clears the View ribbon");
    near(rect(corner).left,rect(grid).left+grid.clientLeft,"Level column remains pinned");
    near(rect(secondHeader).left,rect(secondCell).left,"Header stays horizontally aligned");
    tableController.abort();
    detail.scrollTop=0;
    detail.innerHTML = ${JSON.stringify(previewMarkup)};
    const reference = detail.querySelector(".native-class-reference");
    const assertFits = (element, label) => check(element.scrollWidth <= element.clientWidth + 2,
        label + " overflows: " + element.scrollWidth + " > " + element.clientWidth);
    for (const width of [Math.floor(rect(detail).width)-24, 360, 280]) {
        if(width > rect(detail).width) continue;
        reference.style.width = width + "px";
        reference.style.maxWidth = "100%";
        for(const element of reference.querySelectorAll(".native-class-portion-grid,.native-class-portion,.native-class-preview-size-grid,.native-class-preview-size,.native-class-preview-control")) {
            if(rect(element).width>0) assertFits(element,element.className);
        }
        // The real Sour label previously squeezed d8 into two lines.
        for(const value of ["d6","d8","d10","d12"]){
            const die = [...reference.querySelectorAll(".native-class-flavor-effects dd")].find(node=>node.textContent===value);
            check(!!die,"Rendered Sour die is present");
            const textRange = document.createRange();
            textRange.selectNodeContents(die);
            check(textRange.getClientRects().length===1,value+" stays on one line");
            assertFits(die.closest("article"),"Sour card");
        }
        for(const input of reference.querySelectorAll(".native-class-portion select")) {
            const card = input.closest(".native-class-portion");
            check(rect(input).right <= rect(card).right + 2, "Portion selector stays in card");
        }
    }
    document.body.dataset.layoutResult = "pass";
} catch (error) {
    document.body.dataset.layoutResult = "fail";
    document.getElementById("result").textContent = error.message;
}
</script></body></html>`;

const temp = mkdtempSync(join(tmpdir(), "wiki-reader-layout-"));
try {
    const file = join(temp, "layout.html");
    writeFileSync(file, fixture);
    for (const size of ["1600,900", "1360,900", "768,900", "500,900"]) {
        const result = spawnSync(chrome, ["--headless", "--no-sandbox", "--disable-dev-shm-usage",
            "--disable-gpu", "--no-first-run", "--no-default-browser-check",
            "--user-data-dir=" + join(temp, "profile-" + size), "--window-size=" + size,
            "--dump-dom", "file://" + file], { encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
        assert.equal(result.status, 0, result.error?.message ?? result.stderr);
        assert.match(result.stdout, /<body data-layout-result="pass">/,
            "Reader layout failed at " + size + ": " +
            (result.stdout.match(/<pre id="result">([^<]*)<\/pre>/)?.[1] ?? "No result"));
    }
    console.log("Chromium reader layout passed: hosted and standalone, desktop/tablet/compact, all detail states, divider insertion, and rendered reference cards at narrow content widths.");
} finally {
    rmSync(temp, { recursive: true, force: true });
}
