import { renderProgressionChart } from "./native-class-progression-chart.js";
import { decorateBatchPreview } from "./native-class-preview-layout.js";
// Generic presentation for Core-provided hypothetical reference controls and
// results. The browser never implements a class-specific mechanical formula.
const text = value => typeof value === "string";
const finite = value => typeof value === "number" && Number.isFinite(value);
const key = /^[a-z][a-zA-Z0-9]{0,39}$/;
let previewSequence = 0;
const outcomeLabels = {
    "capacity-eligible": "Fits available capacity",
    "dimension-limit": "Exceeds maximum dimension",
    "insufficient-capacity": "Exceeds available capacity"
};
const displayOutcome = value => Object.hasOwn(outcomeLabels,value) ? outcomeLabels[value] : value;
const validFacts = facts => Array.isArray(facts) && facts.length <= 100 &&
    facts.every(f => f && text(f.label) && text(f.value));
const optionalList = (items, limit, validate) => items == null ||
    (Array.isArray(items) && items.length <= limit && items.every(validate));
function validPreview(value) {
    return value && text(value.title) && text(value.description) &&
        (value.availabilityMessage == null || text(value.availabilityMessage)) &&
        Array.isArray(value.controls) && value.controls.length <= 16 &&
        new Set(value.controls.map(c => c?.key)).size === value.controls.length &&
        value.controls.every(c => c && key.test(c.key) && text(c.label) &&
            (c.disabled === undefined || typeof c.disabled === "boolean") && (c.group == null || text(c.group)) &&
            (c.help == null || text(c.help)) &&
            (c.kind === "boolean" ? typeof c.value === "boolean" :
                c.kind === "choice" ? finite(c.value) && Array.isArray(c.options) && c.options.length > 0 &&
                    c.options.length <= 100 && c.options.every(o => o && finite(o.value) && text(o.label)) &&
                    new Set(c.options.map(o => o.value)).size === c.options.length && c.options.some(o => o.value === c.value) :
                c.kind === "number" && [c.value,c.min,c.max,c.step].every(finite) &&
                c.min <= c.value && c.value <= c.max && c.step > 0)) &&
        validFacts(value.facts) &&
        optionalList(value.groups, 20, g => g && text(g.title) &&
            Array.isArray(g.cards) && g.cards.length <= 100 &&
            g.cards.every(c => c && text(c.title) && (c.description == null || text(c.description)) && (c.activityId == null || text(c.activityId)) && validFacts(c.facts))) &&
        optionalList(value.meters, 20, m => m && text(m.label) && text(m.unit) &&
            finite(m.value) && finite(m.maximum) && m.maximum > 0 && m.value >= 0 && m.value <= m.maximum) &&
        optionalList(value.sizeComparisons, 20, g => g && text(g.title) &&
            Array.isArray(g.sizes) && g.sizes.length > 0 && g.sizes.length <= 30 &&
            g.sizes.every(s => s && text(s.label) && text(s.unit) && text(s.requiredCapacity) &&
                text(s.status) && typeof s.geometryEligible === "boolean" &&
                [s.width,s.height,s.depth].every(n => finite(n) && n > 0))) &&
        optionalList(value.charts, 20, chart => chart && text(chart.title) && text(chart.xLabel) &&
            Array.isArray(chart.series) && chart.series.length <= 12 && chart.series.every(s => s && text(s.name) &&
                Array.isArray(s.points) && s.points.length <= 200 && s.points.every(p => p && finite(p.x) && finite(p.y) && p.y >= 0))) &&
        Array.isArray(value.tables) && value.tables.length <= 20 &&
        value.tables.every(t => t && text(t.title) && (t.detailOnly == null || typeof t.detailOnly === "boolean") && Array.isArray(t.columns) &&
            t.columns.length > 0 && t.columns.length <= 30 && t.columns.every(text) &&
            Array.isArray(t.rows) && t.rows.length <= 200 &&
            t.rows.every(row => Array.isArray(row) && row.length === t.columns.length && row.every(text)));
}
const element = (tag, content, attrs = {}) => {
    const el = document.createElement(tag);
    if (content !== undefined) el.textContent = content;
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    return el;
};
export function renderClassReferencePreview(reader, ruleId, { projectTables = null, restoreTables = null, tablesFirst = false } = {}) {
    if (typeof reader?.classReference !== "function") return null;
    const section = element("section", undefined, { class: "native-class-calculated-reference" });
    section.hidden = true;
    const status = element("p", "", { role: "status", "aria-live": "polite", class: "native-class-help" });
    const content = element("div");
    section.append(status, content);
    const prefix = "class-preview-" + (++previewSequence) + "-";
    let revision = 0;
    let lastInputs = {};
    async function load(inputs) {
        const request = ++revision;
        const originatingFocus = document.activeElement;
        const focusKey = content.contains(originatingFocus) ? originatingFocus.getAttribute("data-preview-input") : null;
        status.textContent = "Recalculating current Core reference…";
        // The standalone authored activities are the fallback whenever
        // the computed presentation is pending or unavailable.
        for (const activity of section.referenceActivities ?? []) activity.hidden = false;
        for (const input of content.querySelectorAll("[data-preview-input]")) {
            // The old availability state is no longer current. Prevent
            // dependent selections until the new authoritative response.
            if (input.type === "checkbox" || input.tagName === "SELECT") {
                if (input === document.activeElement && !input.disabled) {
                    input.setAttribute("aria-disabled","true");
                    input.setAttribute("data-preview-pending","true");
                } else input.disabled = true;
                const pending = input.closest("label")?.querySelector(".native-class-preview-control-pending");
                if (pending) pending.hidden = false;
            }
        }
        section.setAttribute("aria-busy", "true");
        // Keep input controls available, but never present old results as if
        // they applied to newly changed inputs.
        for (const old of content.querySelectorAll(".native-class-preview-results")) old.hidden = true;
        for (const batch of content.querySelectorAll("[data-interactive-results]")) {
            batch.setAttribute("aria-busy","true");
            for (const old of batch.querySelectorAll(".native-class-portion-icon,.native-class-preview-card dl")) old.hidden = true;
        }
        try {
            const value = await reader.classReference(ruleId, { ...inputs });
            if (request !== revision || !section.isConnected) return;
            if (value === null) {
                content.replaceChildren();
                restoreTables?.();
                section.hidden = true;
                return;
            }
            if (!validPreview(value)) throw new Error("Invalid reference preview.");
            section.hidden = false;
            lastInputs = Object.fromEntries(value.controls.map(c => [c.key, c.value]));
            // Read focus just before committing, including after an async table
            // projection. Do not steal focus if the reader has tabbed away.
            const heading = element("h4", value.title);
            const description = element("p", value.description);
            const controls = element("div", undefined, { class: "native-class-preview-controls" });
            const groupStates = new Map([...content.querySelectorAll("details[data-preview-group]")]
                .map(detail => [detail.getAttribute("data-preview-group"), detail.open]));
            const groupedControls = new Map();
            const controlElements = new Map();
            for (const control of value.controls) {
                const label = element("label", undefined, { class: "native-class-preview-control" });
                const inputId = prefix + control.key;
                const nameId = inputId + "-label";
                label.setAttribute("for",inputId);
                label.append(element("span", control.label,{id:nameId}));
                const input = element(control.kind === "choice" ? "select" : "input", undefined, {
                    id:inputId, "data-preview-input": control.key, "aria-labelledby":nameId
                });
                if (control.kind === "choice") {
                    for (const choice of control.options)
                        input.append(element("option", choice.label, { value: choice.value }));
                    input.value = String(control.value);
                } else if (control.kind === "boolean") {
                    input.type = "checkbox";
                    input.checked = control.value;
                } else {
                    // A compact range is a display choice; bounds and values
                    // are returned by Core. Decimal/wide ranges use number inputs.
                    input.type = control.step === 1 && control.max - control.min <= 100 ? "range" : "number";
                    input.min = String(control.min);
                    input.max = String(control.max);
                    input.step = String(control.step);
                    input.value = String(control.value);
                    const output = element("output", String(control.value), {for:inputId,"aria-hidden":"true"});
                    label.append(output);
                    input.addEventListener("input", () => { output.textContent = input.value; });
                }
                input.disabled = control.disabled === true;
                input.addEventListener("keydown", event => {
                    if(input.hasAttribute("data-preview-pending") && event.key !== "Tab" && event.key !== "Escape")
                        event.preventDefault();
                });
                input.addEventListener("click", event => {
                    if(input.hasAttribute("data-preview-pending")) event.preventDefault();
                });
                input.addEventListener("change", () => {
                    if(input.hasAttribute("data-preview-pending")) {
                        if(input.type === "checkbox") input.checked = Boolean(lastInputs[control.key]);
                        else input.value = String(lastInputs[control.key]);
                        return;
                    }
                    const next = control.kind === "choice" ? Number(input.value) :
                        input.type === "checkbox" ? input.checked : input.valueAsNumber;
                    if (typeof next === "number" && (!finite(next) || !input.checkValidity())) {
                        status.textContent = "Enter a value within the supplied bounds.";
                        return;
                    }
                    lastInputs = { ...lastInputs, [control.key]: next };
                    load(lastInputs);
                });
                label.append(input);
                if(control.help || control.disabled) {
                    const help = element("small",control.help || "Not available for the current inputs.", {
                        id:inputId+"-help",class:"native-class-preview-control-help"
                    });
                    input.setAttribute("aria-describedby",help.id);
                    label.append(help);
                }
                if(control.kind === "boolean" || control.kind === "choice") {
                    const pending = element("small","Waiting for recalculation.",{class:"native-class-preview-control-pending"});
                    pending.hidden = true;
                    label.append(pending);
                }
                controlElements.set(control.key,label);
                if (control.group) {
                    if (!groupedControls.has(control.group)) {
                        const disclosure = element("details", undefined, { class: "native-class-preview-control-group", "data-preview-group": control.group });
                        // Choice groups contain primary selectors; numeric
                        // geometry and other advanced inputs remain collapsed.
                        disclosure.open = groupStates.get(control.group) ?? (control.kind === "choice");
                        const body = element("div", undefined, { class: "native-class-preview-controls" });
                        disclosure.append(element("summary", control.group), body);
                        groupedControls.set(control.group, { disclosure, body });
                    }
                    groupedControls.get(control.group).body.append(label);
                } else controls.append(label);
            }
            const disclosures = [...groupedControls.values()].map(group => group.disclosure);
            const facts = element("dl", undefined, { class: "native-class-preview-facts" });
            for (const fact of value.facts) {
                if (value.availabilityMessage && (fact.label === "Availability" || fact.value === "Not yet available")) continue;
                const item = element("div");
                item.append(element("dt", fact.label), element("dd", fact.label === "Geometry result" ? displayOutcome(fact.value) : fact.value,
                    fact.label === "Geometry result" ? {"data-source-value":fact.value} : {}));
                facts.append(item);
            }
            const projected = projectTables ? await projectTables(value.tables) : value.tables;
            if (request !== revision || !section.isConnected) return;
            const tables = projected.map(table => {
                const wrap = element("div", undefined, { class: "native-class-table-scroll", role: "region", tabindex: "0", "aria-label": table.title });
                const grid = element("table", undefined, { class: "native-class-option-progression" });
                const head = element("thead"), header = element("tr");
                for (const column of table.columns) header.append(element("th", column, { scope: "col" }));
                head.append(header);
                const body = element("tbody");
                for (const row of table.rows) {
                    const tr = element("tr");
                    row.forEach((cell, index) => tr.append(element(index === 0 ? "th" : "td",
                        table.columns[index] === "Geometry result" ? displayOutcome(cell) : cell,
                        index === 0 ? { scope: "row" } : table.columns[index] === "Geometry result" ? {"data-source-value":cell} : {})));
                    body.append(tr);
                }
                grid.append(element("caption", table.title), head, body);
                wrap.append(grid);
                if (table.detailOnly) {
                    const disclosure = element("details",undefined,{class:"native-class-reference-table-detail","data-preview-table":table.title});
                    disclosure.open = [...content.querySelectorAll("[data-preview-table]")].find(old=>old.getAttribute("data-preview-table")===table.title)?.open ?? false;
                    disclosure.append(element("summary","Exact data: "+table.title),wrap);
                    return disclosure;
                }
                return wrap;
            });
            const meters = (value.meters ?? []).map(m => {
                const region = element("div", undefined, { class: "native-class-preview-meter" });
                const label = element("div", undefined, { class: "native-class-preview-meter-label" });
                label.append(element("span", m.label), element("strong", m.value + " / " + m.maximum + " " + m.unit));
                const meter = element("meter", undefined, { min: 0, max: m.maximum, value: m.value, "aria-label": m.label });
                region.append(label, meter);
                return region;
            });
            const combinedActivities = new Set();
            const activities = section.referenceActivities ?? [];
            const activityCounts = new Map();
            for(const card of (value.groups ?? []).flatMap(g=>g.cards)) if(card.activityId)
                activityCounts.set(card.activityId,(activityCounts.get(card.activityId)??0)+1);
            const groups = (value.groups ?? []).map(group => {
                const region = element("section", undefined, { class: "native-class-preview-group" });
                region.append(element("h4", group.title));
                if (!group.cards.length) region.append(element("p", "No entries are currently published."));
                const grid = element("div", undefined, { class: "native-class-preview-card-grid" });
                for (const card of group.cards) {
                    const article = element("article", undefined, { class: "native-class-preview-card" });
                    article.append(element("h5", card.title));
                    const matches = card.activityId && activityCounts.get(card.activityId)===1 ?
                        activities.filter(activity=>activity.getAttribute("data-reference-activity")===card.activityId) : [];
                    if (matches.length===1 && !value.availabilityMessage) {
                        // Use the authored activity's presentation once, beside
                        // the authoritative calculated facts. Keep the original
                        // available for failed/unsupported preview reads.
                        const activity=matches[0];
                        combinedActivities.add(activity);
                        for(const child of [...activity.children].slice(1)) article.append(child.cloneNode(true));
                    } else if (card.description) article.append(element("p", card.description));
                    const details = element("dl");
                    for (const fact of card.facts) {
                        const item = element("div");
                        item.append(element("dt", fact.label), element("dd", fact.value));
                        details.append(item);
                    }
                    article.append(details);
                    grid.append(article);
                }
                region.append(grid);
                return region;
            });
            decorateBatchPreview(value, groups, controlElements, groupedControls);
            const sizes = (value.sizeComparisons ?? []).map(group => {
                const region = element("section", undefined, { class: "native-class-preview-size-group" });
                region.append(element("h4", group.title));
                const grid = element("div", undefined, { class: "native-class-preview-size-grid" });
                // Only illustrative scale is calculated here; no geometry test or
                // capacity calculation is performed by the presentation.
                const max = Math.max(...group.sizes.map(s => Math.max(s.width, s.height, s.depth)));
                for (const size of group.sizes) {
                    const item = element("article", undefined, { class: "native-class-preview-size",
                        "data-geometry-eligible": size.geometryEligible });
                    const art = element("div", undefined, { class: "native-class-envelope-art", "aria-hidden": "true" });
                    const box = element("div", undefined, { class: "native-class-envelope-box" });
                    box.style.setProperty("--envelope-width", (size.width / max * 76) + "%");
                    box.style.setProperty("--envelope-height", (size.height / max * 76) + "%");
                    box.style.setProperty("--envelope-depth", (size.depth / max * 12) + "px");
                    art.append(box);
                    item.append(art, element("strong", size.label), element("small", size.width + " × " + size.height + " × " + size.depth + " " + size.unit),
                        element("small", size.requiredCapacity), element("span", displayOutcome(size.status), { class: "native-class-envelope-status", "data-source-value":size.status }));
                    grid.append(item);
                }
                region.append(grid);
                return region;
            });
            const charts = (value.charts ?? []).map(chart => renderProgressionChart(chart.title, chart.series, chart.xLabel)).filter(Boolean);
            const results = element("div", undefined, { class: "native-class-preview-results" });
            // A prepared batch now carries the real per-portion input
            // elements. Keep it visible while a new response is pending,
            // but hide its stale result facts rather than disabling the reader.
            const batch = groups.find(group => group.classList.contains("native-class-prepared-batch"));
            if(batch) batch.setAttribute("data-interactive-results", "true");
            const rawOutcomes = [...new Set([
                ...value.facts.filter(f=>f.label==="Geometry result").map(f=>f.value),
                ...(value.sizeComparisons??[]).flatMap(g=>g.sizes.map(size=>size.status))
            ])];
            const outcomeDetails = rawOutcomes.length ? element("details",undefined,{class:"native-class-technical-details"}) : null;
            if(outcomeDetails) {
                const entries = element("dl");
                rawOutcomes.forEach(code=>entries.append(element("dt",displayOutcome(code)),element("dd",code)));
                outcomeDetails.append(element("summary","Geometry result source codes"),entries);
            }
            results.append(facts, ...meters, ...sizes, ...groups.filter(g=>g!==batch), ...(tablesFirst ? [...tables, ...charts] : [...charts, ...tables]));
            if(outcomeDetails) results.append(outcomeDetails);
            let shownResults=results;
            let shownDescription=description;
            if(value.availabilityMessage) {
                shownDescription=element("p",value.availabilityMessage,{class:"native-class-reference-availability"});
                const future=element("details",undefined,{class:"native-class-reference-future"});
                future.open=content.querySelector(".native-class-reference-future")?.open ?? false;
                future.append(element("summary","Rules when available"),description,results);
                shownResults=future;
            }
            const active = document.activeElement;
            const restoreKey = content.contains(active) ? active.getAttribute("data-preview-input") :
                active === originatingFocus ? focusKey : null;
            if(batch) content.replaceChildren(heading, shownDescription, controls, ...disclosures, batch, shownResults);
            else content.replaceChildren(heading, shownDescription, controls, ...disclosures, shownResults);
            // Hide only precisely identified activities after a successful
            // commit. Unknown or ambiguous IDs retain the static rendering.
            for(const activity of combinedActivities) activity.hidden=true;
            if (restoreKey) {
                const replacement = [...content.querySelectorAll("[data-preview-input]")].find(input =>
                    input.getAttribute("data-preview-input") === restoreKey && !input.disabled);
                const fallback = [...content.querySelectorAll("[data-preview-input]")].find(input => !input.disabled);
                (replacement ?? fallback)?.focus({preventScroll:true});
            }
            status.textContent = "";
        } catch {
            if (request !== revision || !section.isConnected) return;
            section.hidden = false;
            for(const activity of section.referenceActivities ?? []) activity.hidden=false;
            restoreTables?.();
            // Do not leave old results visible after a failed snapshot read.
            const retry = element("button", "Retry current reference", { type: "button" });
            retry.addEventListener("click", () => load(lastInputs));
            content.replaceChildren(retry);
            status.textContent = "Calculated reference unavailable. Reload the rule if the Core catalog has changed.";
        } finally {
            if (request === revision) section.removeAttribute("aria-busy");
        }
    }
    // Defer until the staged native renderer is mounted.
    Promise.resolve().then(() => load({}));
    return section;
}
