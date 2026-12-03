// One presentation for independent class options and their embedded references.
// Every mechanic comes from the native record; unknown fields remain accessible.
const STYLE_ID = "rules-wiki-native-class-styles";
// V14 decorative symbols. No membership, availability or mechanical
// properties are inferred from this mapping; unfamiliar IDs are neutral.
const OPTION_SYMBOLS = Object.freeze({
    "pact.warlock.blade":"sword", "pact.warlock.chain":"chain",
    "pact.warlock.tome":"book", "pact.warlock.talisman":"pendant",
    "artistic-expression.bard.cooking":"pot",
    "artistic-expression.bard.painting":"art",
    "artistic-expression.bard.singing":"mic",
    "artistic-specialization.bard.slow-cooking":"shield",
    "artistic-specialization.bard.fast-food":"sword",
    "artistic-specialization.bard.patisserie":"wand",
    "artistic-specialization.bard.quadratura":"architecture",
    "artistic-specialization.bard.cubism":"cube",
    "artistic-specialization.bard.futurism":"motion",
    "artistic-specialization.bard.thinner":"drop",
    "artistic-specialization.bard.chanting":"music",
    "artistic-specialization.bard.throat-singing":"mic",
    "artistic-specialization.bard.a-cappella":"music"
});
export const classOptionSymbol = id => Object.hasOwn(OPTION_SYMBOLS,id) ? OPTION_SYMBOLS[id] : "reference";
const titleCase = value => String(value).replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ").replace(/\b\w/g, char => char.toUpperCase());
const referenceName = id => titleCase(String(id).split(".").at(-1));
const actionLabels = {
    action:"Action", bonus:"Minor action", reaction:"Reaction", other:"Other activity",
    free:"Free action", movement:"Movement"
};
function presentPrerequisite(value, {node,renderValue,hrefForRule,getRule,fingerprint}) {
    if (!value || value.kind !== "competency-level" || typeof value.id !== "string" ||
        !nativeId.test(value.id) || !validLevel(value.minimumLevel)) return renderValue(value);
    const name = node(hrefForRule ? "a" : "span", {
        text:referenceName(value.id),
        attributes:hrefForRule ? {href:hrefForRule(value.id)} : {}
    });
    const line = node("p",{},name," Competency "+value.minimumLevel);
    if(getRule) Promise.resolve().then(()=>getRule(value.id)).then(envelope=>{
        if(envelope?.rule?.id===value.id && (!fingerprint||envelope.fingerprint===fingerprint) &&
            typeof envelope.rule.name==="string") name.textContent=envelope.rule.name;
    }).catch(()=>{});
    return line;
}

export function ruleParagraphs(text, node, className) {
    return String(text).split(/\n\s*\n/).filter(part => part.trim())
        .map(part => node("p", { text: part.trim(), className }));
}

export function installClassReferenceStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const link = document.createElement("link");
    link.setAttribute("id", STYLE_ID);
    link.setAttribute("rel", "stylesheet");
    link.setAttribute("href", new URL("./native-class-detail.css", import.meta.url).href);
    document.head.append(link);
}

/** Preserve fields from the published option record for display. */
export function normalizeClassOption(rule) {
    const source = rule.definition && typeof rule.definition === "object" ? rule.definition : rule;
    const definition = source.definition && typeof source.definition === "object"
        ? { ...source, ...source.definition } : { ...source };
    delete definition.definition;
    return { id: rule.id, name: rule.name || source.name || referenceName(rule.id),
        kind: rule.kind || source.kind, definition };
}

// A selection may grant ordinary features at authored class levels, independently
// of any elective options nested beneath it. Reuse the existing native feature
// and advancement shapes; do not derive grants from prerequisites or names.
const nativeId = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const validLevel = value => Number.isSafeInteger(value) && value > 0;
function renderOptionProgression(loaded, { node, hrefForRule, heading, handled, getRule, fingerprint, renderValue }) {
    const { definition, kind } = loaded;
    const rows = new Map();
    const add = (level, key, name, id = null, expected = null) => {
        if (!rows.has(level)) rows.set(level, new Map());
        const entries = rows.get(level);
        if (!entries.has(key)) entries.set(key, { name, id, expected });
    };
    const features = Array.isArray(definition.features) && definition.features.every(feature =>
        feature && typeof feature.name === "string" && validLevel(feature.level)) ? definition.features : [];
    for (const [index, feature] of features.entries()) {
        const id = typeof feature.id === "string" && nativeId.test(feature.id) ? feature.id : null;
        add(feature.level, id || "inline:" + index, feature.name, id);
    }
    // This is the same explicit featureGrants shape already consumed by class
    // advancement. Unknown fields remain in the complete source disclosure.
    const progression = definition.progression;
    const rowLevel = row => row.level ?? row.bardLevel;
    const validIds = ids => Array.isArray(ids) && ids.every(id => typeof id === "string" && nativeId.test(id));
    const validProgression = Array.isArray(progression) && progression.length > 0 &&
        progression.every(row => row && validLevel(rowLevel(row)) &&
            (typeof row.description === "string" || validIds(row.featureGrants) || validIds(row.featureIds)) &&
            (row.featureGrants === undefined || validIds(row.featureGrants)) &&
            (row.featureIds === undefined || validIds(row.featureIds)));
    if (validProgression) {
        for (const [index, row] of progression.entries()) {
            const level = rowLevel(row);
            if (!rows.has(level)) rows.set(level, new Map());
            if (row.description) add(level, "description:" + index, row.description);
            for (const id of row.featureGrants ?? []) add(level, id, id, id);
            for (const id of row.featureIds ?? []) add(level, id, id, id, kind === "artistic-specialization"
                ? { kind: "artistic-specialization-feature", parent: loaded.id, level } : null);
        }
        if (progression.every(row => Object.keys(row).every(key => ["level", "bardLevel", "featureGrants", "featureIds", "description"].includes(key))))
            handled.add("progression");
    }
    if (!rows.size) return null;
    const linked = [];
    const pending = new Map();
    const resolve = id => {
        if (!pending.has(id)) pending.set(id, Promise.resolve().then(() => getRule(id)).then(envelope => {
            if (envelope?.rule?.id !== id || (fingerprint && envelope.fingerprint !== fingerprint))
                throw new Error("Reference identity or snapshot mismatch.");
            return normalizeClassOption(envelope.rule);
        }));
        return pending.get(id);
    };
    const featureCell = ({ name, id, expected }, level) => {
        if (!id || !hrefForRule) return node("span", { text: name });
        const link = node("a", { text: name, attributes: { href: hrefForRule(id) } });
        // Inline features already include their authoritative name and full rules.
        // Independent feature records are resolved by exact ID, not by title casing.
        if (name === id && typeof getRule === "function") {
            const detail = node("section", { className: "native-class-linked-feature",
                attributes: { "data-linked-feature-id": id, "data-class-level": level } },
                node("p", { text: "Loading feature reference…" }));
            linked.push(detail);
            resolve(id).then(feature => {
                if (expected && (feature.kind !== expected.kind ||
                    feature.definition.parentSpecialization !== expected.parent ||
                    feature.definition.minimumBardLevel !== expected.level))
                    throw new Error("Feature does not belong to this progression occurrence.");
                link.textContent = feature.name;
                detail.replaceChildren(node("h4", { text: "Level " + level + " · " + feature.name }),
                    renderClassOptionContent({ id: feature.id, name: feature.name, kind: feature.kind,
                        definition: feature.definition }, { node, renderValue, hrefForRule, embedded: true }),
                    node("a", { text: "Full feature reference", attributes: { href: hrefForRule(id) } }));
            }).catch(() => {
                link.textContent = id + " (reference unavailable)";
                link.removeAttribute("href");
                detail.replaceChildren(node("p", { text: "Feature reference unavailable: " + id }));
            });
        }
        return link;
    };
    const table = node("table", { className: "native-class-option-progression" },
        node("thead", {}, node("tr", {},
            node("th", { text: "Class level", attributes: { scope: "col" } }),
            node("th", { text: "Features", attributes: { scope: "col" } }))),
        node("tbody", {}, ...[...rows.entries()].sort(([a], [b]) => a - b).map(([level, entries]) =>
            node("tr", {},
                node("th", { text: level, attributes: { scope: "row" } }),
                node("td", {}, ...(entries.size ? [...entries.values()].map(entry =>
                    node("div", {}, featureCell(entry, level))) : [node("span", { text: "—" })]))))));
    return node("section", { className: "native-class-option-rules" },
        node(heading, { text: "Feature progression" }), table,
        ...(linked.length ? [node("div", { className: "native-class-linked-features" }, ...linked)] : []));
}

/** Render embedded and standalone class options from the same native record. */
export function renderClassOptionContent(rule, { node, renderValue, hrefForRule, embedded = false, getRule = null, fingerprint = null, preview = null }) {
    const loaded = normalizeClassOption(rule);
    const { definition: definition, kind } = loaded;
    const root = node("div", { className: "native-class-option-reference" });
    const handled = new Set(["id", "name", "kind", "definition", "description", "referenceSummary"]);
    const sectionHeading = embedded ? "h5" : "h3";
    const featureHeading = embedded ? "h6" : "h4";
    if (!embedded) {
        root.append(node("header", { className: "native-class-header" },
            node("span", { className: "native-class-eyebrow", text: titleCase(kind || "Class option") }),
            node("h2", { className:"native-class-option-title" },
                node("span", {className:"native-class-choice-symbol symbol-"+classOptionSymbol(loaded.id),attributes:{"aria-hidden":"true"}}),
                loaded.name)));
    }
    const facts = node("dl", { className: "native-class-option-facts" });
    const fact = (key, label, value) => {
        if (value === undefined || value === null) return;
        handled.add(key);
        facts.append(node("div", {}, node("dt", { text: label }),
            node("dd", {}, value instanceof Node ? value : String(value))));
    };
    if (embedded) handled.add("parentClass");
    else if (definition.parentClass && hrefForRule) fact("parentClass", "Class",
        node("a", { text: referenceName(definition.parentClass),
            attributes: { href: hrefForRule(definition.parentClass) } }));
    for (const key of ["availableAtWarlockLevel", "minimumWarlockLevel", "minimumBardLevel", "availableAtClassLevel", "minimumClassLevel", "minimumLevel"]) {
        if (Number.isInteger(definition[key])) fact(key, key.includes("Warlock") ? "Warlock level" : key.includes("Bard") ? "Bard level" : "Class level", `${definition[key]}+`);
    }
    if (definition.parentExpression && hrefForRule) fact("parentExpression", "Artistic Expression",
        node("a", { text: referenceName(definition.parentExpression), attributes: { href: hrefForRule(definition.parentExpression) } }));
    if (definition.parentSpecialization && hrefForRule) fact("parentSpecialization", "Artistic Specialization",
        node("a", { text: referenceName(definition.parentSpecialization), attributes: { href: hrefForRule(definition.parentSpecialization) } }));
    if (definition.training?.id && hrefForRule) {
        fact("training", "Associated training", node("a", { text: referenceName(definition.training.id),
            attributes: { href: hrefForRule(definition.training.id) } }));
        // The entire grant remains available for inspection below.
        handled.delete("training");
    }
    if (Array.isArray(definition.castingMethodGrant?.methods)) {
        fact("castingMethodGrant", "Casting Method", definition.castingMethodGrant.methods.map(titleCase).join(", "));
        handled.delete("castingMethodGrant");
    }
    if (definition.requiredPact) fact("requiredPact", "Requires Pact", hrefForRule
        ? node("a", { text: referenceName(definition.requiredPact), attributes: { href: hrefForRule(definition.requiredPact) } })
        : referenceName(definition.requiredPact));
    else if (Object.hasOwn(definition, "requiredPact")) handled.add("requiredPact");
    fact("invocationCost", "Invocation cost", definition.invocationCost);
    fact("cost", "Invocation cost", definition.cost);
    if (typeof definition.repeatable === "boolean") fact("repeatable", "Repeatable", definition.repeatable ? "Yes" : "No");
    fact("rulesVersion", "Rule version", definition.rulesVersion);
    if (typeof definition.rulesStatus === "string") fact("rulesStatus", "Rules status", titleCase(definition.rulesStatus));
    if (definition.selectable === false) fact("selectable", "Availability", "Not selectable");
    if (validLevel(definition.specializationSelectionLevel)) fact("specializationSelectionLevel", "Specialization selection level", definition.specializationSelectionLevel);
    if (typeof definition.specializationStatus === "string") fact("specializationStatus", "Specialization status", titleCase(definition.specializationStatus));
    fact("cantripPrerequisite", "Cantrip prerequisite", definition.cantripPrerequisite);
    if (facts.children.length) root.append(facts);
    if (typeof definition.description === "string") root.append(...ruleParagraphs(
        definition.description, node, "native-class-option-description"));

    // Use the authored reference title to identify its related inline
    // feature where possible; otherwise keep it near the introduction.
    const featureList = Array.isArray(definition.features) && definition.features.every(feature =>
        feature && typeof feature.name === "string" && validLevel(feature.level)) ? definition.features : [];
    const matchingFeature = preview && typeof definition.referenceMechanics?.title === "string"
        ? featureList.find(feature => feature.name === definition.referenceMechanics.title) : null;
    if (preview && !matchingFeature) root.append(preview);

    if (definition.prerequisite !== undefined) {
        handled.add("prerequisite");
        root.append(node("section", { className: "native-class-option-rules" },
            node(sectionHeading, { text: "Prerequisites" }), presentPrerequisite(definition.prerequisite,
                {node,renderValue,hrefForRule,getRule,fingerprint}))); 
        handled.delete("prerequisite");
    }
    let activities = null;
    if (Array.isArray(definition.actionPresentations)) {
        handled.add("actionPresentations");
        activities = node("section", { className: "native-class-option-rules" },
            node(sectionHeading, { text: "Activities and effects" }),
            ...definition.actionPresentations.map(activity => node("section", { className: "native-class-option-feature",
                attributes: typeof activity.id === "string" ? {"data-reference-activity":activity.id} : {} },
                node(featureHeading, { text: activity.name ?? activity.id }),
                ...(typeof activity.description === "string" ? ruleParagraphs(activity.description, node) : []),
                ...(typeof activity.actionType === "string" ? [node("p", { className: "native-class-activity-action",
                    text: Object.hasOwn(actionLabels,activity.actionType) ? actionLabels[activity.actionType] : titleCase(activity.actionType) })] : []),
                ...(["cost", "duration", "range", "limits", "requirements", "resourceCost"].filter(key => activity[key] !== undefined)
                    .map(key => node("div", { className: "native-class-activity-property" },
                        node("strong", { text: titleCase(key) }), renderValue(activity[key])))),
                node("details", { className: "native-class-technical-details" },
                    node("summary", { text: "Activity source and automation details" }),
                    renderValue(Object.fromEntries(Object.entries(activity).filter(([key]) => !["name", "description",
                        "cost", "duration", "range", "limits", "requirements", "resourceCost"].includes(key))))))));
        if (preview) preview.referenceActivities = [...activities.children].filter(item => item.hasAttribute?.("data-reference-activity"));
        if (kind !== "artistic-specialization") root.append(activities);
    }
    for (const [key, value] of Object.entries(definition)) {
        const improvement = /^deepenedAtLevel(\d+)$/.exec(key);
        if (!improvement || typeof value !== "string") continue;
        handled.add(key);
        root.append(node("section", { className: "native-class-option-improvement" },
            node(sectionHeading, { text: `Level ${improvement[1]} · Deepened Pact` }), ...ruleParagraphs(value, node)));
    }
    const featureProgression = renderOptionProgression(loaded, { node, hrefForRule, heading: sectionHeading, handled, getRule, fingerprint, renderValue });
    if (featureProgression) root.append(featureProgression);
    else if (kind === "artistic-specialization" && Array.isArray(definition.progression) && !definition.progression.length) {
        handled.add("progression");
        root.append(node("section", { className: "native-class-option-rules" },
            node(sectionHeading, { text: "Feature progression" }),
            node("p", { text: "No progression is currently published." })));
    }
    if (Array.isArray(definition.features) && definition.features.every(feature =>
        feature && typeof feature.name === "string" && validLevel(feature.level))) {
        handled.add("features");
        root.append(node("section", { className: "native-class-option-rules" },
            node(sectionHeading, { text: kind === "patron" ? "Patron features" : kind === "artistic-expression" ? "Expression features" : kind === "artistic-specialization" ? "Specialization features" : "Option features" }),
            ...definition.features.map(feature => {
                const section = node("section", { className: "native-class-option-feature" },
                    node(featureHeading, { text: `Level ${feature.level} · ${feature.name}` }));
                if (typeof feature.description === "string") section.append(...ruleParagraphs(feature.description, node));
                const extra = Object.fromEntries(Object.entries(feature).filter(([key]) =>
                    !["level", "name", "description"].includes(key)));
                if (Object.keys(extra).length) section.append(renderValue(extra));
                if (preview && feature === matchingFeature) section.append(preview);
                return section;
            })));
    }
    if (activities && kind === "artistic-specialization") root.append(activities);
    const access = definition.spellAccess;
    if (access && Array.isArray(access.grants) && access.grants.every(grant =>
        Number.isInteger(grant?.level) && Array.isArray(grant.spells))) {
        handled.add("spellAccess");
        const schedule = node("section", { className: "native-class-option-rules" },
            node(sectionHeading, { text: "Spell grants" }));
        if (typeof access.description === "string") {
            schedule.append(...ruleParagraphs(access.description, node));
        } else if (access.defaultMode === "automatic-known-no-ordinary-selection-cost") {
            schedule.append(node("p", { text: "These spells are automatically known and do not use ordinary spells-known selections." }));
        }
        const table = node("table", { className: "native-class-option-spells" },
            node("thead", {}, node("tr", {}, node("th", { text: "Class level", attributes: { scope: "col" } }),
                node("th", { text: "Spells", attributes: { scope: "col" } }))),
            node("tbody", {}, ...access.grants.map(grant => node("tr", {},
                node("th", { text: grant.level, attributes: { scope: "row" } }),
                node("td", { text: grant.spells.join(", ") })))));
        schedule.append(table);
        const extra = Object.fromEntries(Object.entries(access).filter(([key]) => !["grants", "description"].includes(key)
            && !(key === "defaultMode" && access.defaultMode === "automatic-known-no-ordinary-selection-cost")));
        const complete = access.grants.filter(grant => Object.keys(grant).some(key => !["level", "spells"].includes(key)));
        if (complete.length) extra.completeGrantRecords = complete;
        if (Object.keys(extra).length) schedule.append(node("details", { className: "native-class-technical-details" },
            node("summary", { text: "Other spell-access rules and playtest modes" }), renderValue(extra)));
        root.append(schedule);
    }
    const other = Object.fromEntries(Object.entries(definition).filter(([key]) => !handled.has(key)));
    if (Object.keys(other).length) root.append(node("details", { className: "native-class-technical-details" },
        node("summary", { text: "Additional rules and source details" }), renderValue(other)));
    return root;
}
