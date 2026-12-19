import { scrollNativeClassTarget } from "./native-class-navigation.js";
import { renderClassCustomizations, discoverOwnedOptions, classSystemLabel } from "./native-class-customization.js";
import { createClassReturnState } from "./native-class-view-state.js";
import { ruleParagraphs } from "./native-class-option-detail.js";
import { readingKey } from "./rules-context.js";
import { renderProgressionChart } from "./native-class-progression-chart.js";
// Native class reference. The class document and linked feature records are
// authoritative; this renderer only presents their contents.
const CLASS_STYLE_ID = "rules-wiki-native-class-styles";
const EXCLUDED_PROGRESS_COLUMNS = new Set([
    "level", "featureGrants", "improvements", "baseAttackBonus", "baseSaves",
    "iterativeBaseAttackBonuses", "spellSlotsBySpellLevel", "availableChannelDivinityEffects",
    // Named milestone arrays are rendered dynamically, not as Warlock-specific columns.
]);
const CORE_FIELDS = [
    ["Hit Die", "hitDie"], ["Spellcasting ability", "spellcastingAbility"], ["Attack progression", "attackProgression"],
    ["Saving throws", "savingThrowProficiencies"], ["Armor training", "armorProficiencies"],
    ["Weapon training", "weaponProficiencies"], ["Skill choices", "skillChoices"]
];
const COLUMN_LABELS = {
    proficiencyBonus: "Prof.", invocationsElectiveTotal: "Invocations",
    pactSlots: "Pact slots", pactSlotLevel: "Slot level",
    ordinaryCantripsKnown: "Cantrips", ordinarySpellsKnown: "Spells known",
    cantripsKnown: "Cantrips", leveledSpellsKnown: "Spells known",
    sorceryPointMaximum: "Sorcery points", metamagicOptionsKnown: "Metamagic options",
    rageUses: "Rages", battleRageDamage: "Rage damage", channelDivinityUses: "Channel Divinity",
    wildShapeCharges: "Wild Shape", weaponMasteryChoices: "Weapon masteries"
};
const PREFERRED_COLUMNS = ["proficiencyBonus", "pactSlots", "pactSlotLevel",
    "invocationsElectiveTotal", "sorceryPointMaximum", "rageUses", "battleRageDamage",
    "channelDivinityUses", "wildShapeCharges", "cantripsKnown", "ordinaryCantripsKnown",
    "ordinarySpellsKnown", "leveledSpellsKnown", "weaponMasteryChoices"];
const expandedName = key => COLUMN_LABELS[key] ?? label(key);
// Column membership follows the published class progression schema, not the
// class name. Presentation groups do not imply additional grants or costs.
const MAGIC_COLUMNS = new Set(["pactSlots", "pactSlotLevel", "ordinaryCantripsKnown",
    "ordinarySpellsKnown", "cantripsKnown", "leveledSpellsKnown", "maximumSpellAccessLevel",
    "mysticArcanumSpellLevels", "mysticArcanumLevels", "mysticArcanumSpellLevel"]);
const isMagicColumn = key => MAGIC_COLUMNS.has(key) || key.startsWith("spellSlotsBySpellLevel:");
const CUSTOMIZATION_FIELDS = [
    ["Class options", "classOptions"],
    ["Wizard specialization", "wizardSpecialization"],
    ["Companion path", "companionPathChoice"],
    ["Special ability choices", "specialAbilityOptionIds"],
    ["Feature choices", "selectableOptionFeatures"],
    ["Divine order choices", "selectedDivineOrderChoices"],
    ["Blessed strikes choices", "selectedBlessedStrikesChoices"],
    ["Choice-only features", "choiceOnlyFeatureIds"]
];
const SPECIAL_FIELDS = new Set([
    ...CORE_FIELDS.map(([, key]) => key), ...CUSTOMIZATION_FIELDS.map(([, key]) => key),
    "description", "progression", "inlineFeatures", "classType", "levelRange", "band",
    "subclasses", "prestigeClasses", "startingEquipment", "pillarSystem",
    "alphaVersion", "rulesStatus", "playtestMode", "sourcePackage", "separateGrants",
    "customizationSystems", "customizationSystemIds", "subclassPresets", "subclassPresetIds", "selectionRules", "referenceNotes", "playtestNotes"
]);

function node(tag, { text, className, attributes, onClick, onChange } = {}, ...children) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = String(text);
    if (className) el.className = className;
    for (const [key, value] of Object.entries(attributes ?? {})) {
        if (value !== null && value !== undefined) el.setAttribute(key, String(value));
    }
    if (onClick) el.addEventListener("click", onClick);
    if (onChange) el.addEventListener("change", onChange);
    for (const child of children.flat(Infinity)) {
        if (child === null || child === undefined || child === false) continue;
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
}

function label(value) {
    return String(value).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ")
        .replace(/\b\w/g, char => char.toUpperCase());
}

function valueLabel(value) {
    if (value === null || value === undefined) return "—";
    if (Array.isArray(value)) return value.length ? value.map(valueLabel).join(", ") : "None";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "object") {
        if (Number.isInteger(value.faces)) return `${value.number > 1 ? value.number : ""}d${value.faces}`;
        return Object.entries(value).map(([key, item]) => `${label(key)}: ${valueLabel(item)}`).join("; ") || "None";
    }
    return String(value).replace(/-/g, " ");
}

function featureAnchor(id, level, firstLevel) {
    const first = firstLevel.get(id);
    return `native-class-feature-${encodeURIComponent(id)}`
        + (first === undefined || first === level ? "" : `-level-${level}`);
}

function featureName(id) {
    return label(String(id).split(".").at(-1)
        .replace(/-level-\d+$/, "")
        .replace(/-\d+-dice?$/, ""));
}

function installStyles() {
    if (document.getElementById(CLASS_STYLE_ID)) return;
    const link = document.createElement("link");
    link.setAttribute("id", CLASS_STYLE_ID);
    link.setAttribute("rel", "stylesheet");
    link.setAttribute("href", new URL("./native-class-detail.css", import.meta.url).href);
    document.head.append(link);
}

function section(id, heading, ...contents) {
    return node("section", { className: "native-class-section", attributes: { id } },
        node("h3", { text: heading }), ...contents);
}

function renderSummary(definition, presentation, renderValue) {
    if (presentation) {
        const grid = node("dl", { className: "native-class-traits" });
        for (const field of presentation.identityFields) grid.append(node("div", { className: "native-class-trait" },
            node("dt", { text: field.label }), node("dd", {}, field.label === "Hit Die" ? valueLabel(field.value) : renderValue(field.value))));
        return section("native-class-traits", "Class traits", grid);
    }
    const traits = CORE_FIELDS.filter(([, key]) => (definition[key] !== undefined && definition[key] !== null)
        || (key === "spellcastingAbility" && definition.spellcasting?.ability));
    const summary = section("native-class-traits", "Class traits");
    const grid = node("dl", { className: "native-class-traits" });
    for (const [heading, key] of traits) {
        const choices = definition[key] ?? (key === "spellcastingAbility" ? definition.spellcasting?.ability : undefined);
        const count = choices?.count ?? choices?.choose;
        const value = key === "skillChoices" && Number.isInteger(count) && typeof choices?.from === "string"
            ? `Choose ${count} from ${choices.from}` : key === "skillChoices" && Number.isInteger(count) && Array.isArray(choices?.from)
            ? `Choose ${count} from ${choices.from.map(skill => {
                const identity = String(skill);
                return label(identity.startsWith("skill.") ? identity.slice(6) : identity);
            }).join(", ")}` : valueLabel(choices);
        grid.append(node("div", { className: "native-class-trait" },
            node("dt", { text: heading }), node("dd", { text: value })));
    }
    summary.append(grid);
    return summary;
}

function scalarColumns(rows) {
    const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
    return keys.filter(key => !EXCLUDED_PROGRESS_COLUMNS.has(key) && rows.some(row => {
        const value = row[key];
        return (typeof value === "number" && Number.isFinite(value))
            || (typeof value === "string" && value.length > 0);
    }));
}

function progressionCell(row, key) {
    if (key.startsWith("spellSlotsBySpellLevel:")) {
        const value = row.spellSlotsBySpellLevel?.[Number(key.split(":")[1])];
        return Number.isInteger(value) && value > 0 ? value : "—";
    }
    if (key === "baseAttackBonus") return row.baseAttackBonus ?? "—";
    if (["fortitude", "reflex", "will"].includes(key)) return row.baseSaves?.[key] ?? "—";
    const value = row[key];
    return value === null || value === undefined ? "—" : valueLabel(value);
}

function relatedFeatures(row) {
    return (Array.isArray(row?.relatedFeatures) ? row.relatedFeatures : []).filter(feature =>
        typeof feature?.name === "string" && typeof feature.ruleId === "string");
}

function relatedFeatureLinks(row, hrefForRule) {
    return relatedFeatures(row).map(feature => node("a", {
        text: feature.name, className: "native-class-related-feature",
        attributes: { href: hrefForRule(feature.ruleId) }
    }));
}

// Show each published level row as supplied; feature definitions are separate
// records and must not be invented from names or table cells.
// The selection-system record owns these schedules. A milestone is an
// opportunity or scheduled progression occurrence, not proof of eligibility.
function renderArtisticProgression({ id, classId, getRule, fingerprint, onSchedule }, rows, hrefForRule) {
    const section = node("section", { className: "native-class-artistic-progression" },
        node("h4", { text: "Artistic progression" }));
    const content = node("div", {}, node("p", { text: "Loading artistic advancement rules…" }));
    section.append(content, node("a", { text: "Full artistic advancement rules", attributes: { href: hrefForRule(id) } }));
    const fields = [["specializationProgressionLevels", "Specialization progression"],
        ["techniqueSelectionLevels", "Technique selection opportunities"]];
    const scheduleRead = Promise.resolve().then(() => getRule(id)).then(envelope => {
        const record = envelope?.rule;
        const source = record?.definition?.definition ?? record?.definition;
        if (record?.id !== id || record.kind !== "rule" || source?.classId !== classId ||
            (fingerprint && envelope.fingerprint !== fingerprint))
            throw new Error("Artistic advancement record mismatch.");
        const schedules = fields.filter(([key]) => Array.isArray(source[key]) &&
            source[key].every(level => Number.isSafeInteger(level) && level > 0));
        if (!schedules.length) {
            content.replaceChildren(node("p", { text: "No structured artistic advancement schedule is currently published." }));
            return;
        }
        onSchedule?.(source, schedules);
        const levels = [...new Set([...rows.map(row => row.level), ...schedules.flatMap(([key]) => source[key])])]
            .sort((a,b) => a-b);
        const table = node("table", { className: "native-class-option-progression" },
            node("thead", {}, node("tr", {}, node("th", { text: "Class level", attributes: { scope: "col" } }),
                ...schedules.map(([, title]) => node("th", { text: title, attributes: { scope: "col" } })))),
            node("tbody", {}, ...levels.map(level => node("tr", {},
                node("th", { text: level, attributes: { scope: "row" } }),
                ...schedules.map(([key]) => node("td", { text: source[key].includes(level) ? "Scheduled" : "—",
                    attributes: { "data-artistic-schedule": key, "data-level": level } }))))));
        const scheduleTable = node("div", { className: "native-class-table-scroll", attributes: { role: "region", tabindex: "0",
            "aria-label": "Artistic advancement schedule" } }, table);
        content.replaceChildren(...(typeof source.description === "string" ? ruleParagraphs(source.description, node) : []),
            scheduleTable,
            node("p", { className: "native-class-help", text: "Selection and progression depend on the applicable Expression and published prerequisites." }));
        return { source, schedules, levels, scheduleTable };
    }).catch(() => {
        content.replaceChildren(node("p", { text: "Artistic advancement reference unavailable." }));
        return null;
    });
    // Join only an explicitly recognized Core table and the matching level
    // domain. All values and schedule occurrences remain Core-owned.
    section.referenceTableOptions = {
        tablesFirst: true,
        async projectTables(tables) {
            const schedule = await scheduleRead;
            if (!schedule) return tables;
            const candidates = tables.filter(t => t.title === "Level-by-level resource reference" &&
                t.columns[0] === "Bard level" &&
                t.rows.length === schedule.levels.length &&
                new Set(t.rows.map(row => row[0])).size === t.rows.length &&
                t.rows.every(row => schedule.levels.includes(Number(row[0])) && String(Number(row[0])) === row[0]));
            if (candidates.length !== 1) {
                schedule.scheduleTable.hidden = false;
                return tables;
            }
            const selected = candidates[0];
            schedule.scheduleTable.hidden = true;
            return tables.map(t => t !== selected ? t : ({
                title: "Artistic resources and advancement",
                columns: [...t.columns, ...schedule.schedules.map(([, title]) => title)],
                rows: t.rows.map(row => [...row, ...schedule.schedules.map(([key]) =>
                    schedule.source[key].includes(Number(row[0])) ? "Scheduled" : "—")])
            }));
        },
        restoreTables() { scheduleRead.then(schedule => { if (schedule) schedule.scheduleTable.hidden = false; }); }
    };
    return section;
}

function renderProgression(rows, renderValue, firstLevel, registerLabel, hrefForRule, presentation = null, artisticSystem = null) {
    if (!rows.length) return { sectionNode: section("native-class-progression", "Class advancement",
        node("p", { text: "This class has no structured advancement table." })) };
    const keys = ["level", "featureGrants", ...PREFERRED_COLUMNS,
        "baseAttackBonus", "fortitude", "reflex", "will",
        ...[...new Set(rows.flatMap(row => Object.keys(row).filter(key =>
            /Milestones$/.test(key) && Array.isArray(row[key]) && row[key].every(item => typeof item === "string"))))],
        ...scalarColumns(rows)];
    const slotsPublished = rows.some(row => Array.isArray(row.spellSlotsBySpellLevel));
    const magicPublished = slotsPublished || keys.some(key => isMagicColumn(key) &&
        rows.some(row => row[key] !== undefined));
    const splitViews = !presentation && (magicPublished || artisticSystem);
    if (splitViews && slotsPublished) {
        const slotTiers = Math.max(0, ...rows.map(row =>
            Array.isArray(row.spellSlotsBySpellLevel) ? row.spellSlotsBySpellLevel.length : 0));
        for (let i = 0; i < slotTiers; i++) keys.push("spellSlotsBySpellLevel:" + i);
    }
    const seen = new Set();
    const candidates = keys.filter(key => !seen.has(key) && seen.add(key));
    const displayed = candidates.filter(key => key === "level" || key === "featureGrants"
        || rows.some(row => progressionCell(row, key) !== "—"));
    const focused = new Set(["level", "featureGrants"]);
    // Class resources belong in the normal reference; uncommon statistics remain optional.
    for (const key of displayed.filter(key => PREFERRED_COLUMNS.includes(key))) focused.add(key);
    const table = node("table", { className: "native-class-table" });
    const head = node("thead");
    head.append(node("tr", {}, ...displayed.map(key => node("th", {
        text: key === "level" ? "Level" : key === "featureGrants" ? "Features" :
            key === "baseAttackBonus" ? "BAB" : ["fortitude", "reflex", "will"].includes(key)
                ? label(key) : key.startsWith("spellSlotsBySpellLevel:") ? "Slot " + (Number(key.split(":")[1]) + 1) : expandedName(key),
        className: splitViews || focused.has(key) ? "" : "native-class-extra-column",
        attributes: { scope: "col", "data-progression-column": key }
    }))));
    const body = node("tbody");
    const levelRows = new Map();
    for (const row of rows) {
        const tr = node("tr", { attributes: { "data-class-level": row.level } });
        for (const key of displayed) {
            const extra = splitViews || focused.has(key) ? "" : "native-class-extra-column";
            if (key === "level") {
                tr.append(node("th", { text: row.level, attributes: { scope: "row", "data-progression-column": key } }));
            } else if (key === "featureGrants") {
                const cell = node("td", { className: "native-class-table-features", attributes: { "data-progression-column": key } });
                for (const id of row.featureGrants ?? []) {
                    const link = node("a", { text: featureName(id), className: "native-class-feature-short",
                        attributes: { href: `#${featureAnchor(id, row.level, firstLevel)}` } });
                    registerLabel(id, link);
                    cell.append(link);
                }
                cell.append(...relatedFeatureLinks(row, hrefForRule));
                for (const improvement of row.improvements ?? []) {
                    if (typeof improvement === "string") cell.append(node("span", {
                        className: "native-class-progression-improvement", text: improvement }));
                }
                if (!cell.children.length) cell.textContent = "—";
                tr.append(cell);
            } else {
                tr.append(node("td", { className: extra, text: progressionCell(row, key), attributes: { "data-progression-column": key } }));
            }
        }
        body.append(tr);
        levelRows.set(String(row.level), tr);
    }
    table.append(head, body);
    const wrap = node("div", { className: "native-class-table-scroll", attributes: {
        role: "region", tabindex: "0", "aria-label": "Class advancement table",
        "aria-describedby": "native-class-advancement-scroll-help"
    } }, table);
    wrap.classList.add("native-class-advancement-scroll");
    const scrollHelp = node("p", { className: "native-class-help native-class-scroll-guidance",
        attributes: { id: "native-class-advancement-scroll-help" },
        text: "Scroll within the table to read later levels. Scroll horizontally for additional columns when needed; the column headings and Level column stay visible." });
    const sectionNode = section("native-class-progression", "Class advancement",
        node("p", { className: "native-class-help", text: "Follow a feature link to read its rules. Additional progression statistics remain available below." }));
    const controls = node("div", { className: "native-class-controls" });
    const artisticQualifications = artisticSystem ? node("div", { className: "native-class-artistic-qualifications" }) : null;
    const artistic = artisticSystem ? renderArtisticProgression({
        ...artisticSystem,
        onSchedule(source, schedules) {
            // Selection occurrences are not ordinary grants. Mark each authored
            // opportunity in its level row without fabricating a feature ID.
            for (const [key, title] of schedules) for (const level of new Set(source[key])) {
                const cell = levelRows.get(String(level))?.querySelector('[data-progression-column="featureGrants"]');
                if (!cell) continue;
                if (cell.textContent === "—") cell.textContent = "";
                cell.append(node("a", {
                    className: "native-class-scheduled-milestone",
                    text: key === "techniqueSelectionLevels" ? "Artistic Technique selection opportunity" : title,
                    attributes: { href: hrefForRule(artisticSystem.id), "data-artistic-milestone": key }
                }));
            }
            artisticQualifications.replaceChildren(
                node("strong", { text: "Artistic advancement conditions" }),
                ...(typeof source.description === "string" ? ruleParagraphs(source.description, node) : []),
                node("a", { text: "Full artistic advancement rules", attributes: { href: hrefForRule(artisticSystem.id) } }));
            artisticSystem.onSchedule?.(source, schedules);
        }
    }, rows, hrefForRule) : null;
    if (splitViews) {
        const modes = [["class", "Class & features"],
            ...(artistic ? [["artistic", "Artistic progression"]] : []),
            ...(magicPublished ? [["magic", slotsPublished ? "Spellcasting" : "Pact Magic"]] : []),
            ["all", "Full table"]];
        const group = node("div", { className: "native-class-progression-tabs", attributes: { role: "group", "aria-label": "Progression view" } });
        const buttons = new Map();
        const apply = mode => {
            wrap.setAttribute("data-progression-view", mode);
            wrap.hidden = mode === "artistic";
            scrollHelp.hidden = wrap.hidden;
            if (artistic) artistic.hidden = mode !== "artistic" && mode !== "all";
            if (artisticQualifications) artisticQualifications.hidden = mode !== "class";
            for (const [value, button] of buttons) button.setAttribute("aria-pressed", String(value === mode));
            const visible = key => key === "level" || mode === "all" ||
                (mode === "magic" ? isMagicColumn(key) : !isMagicColumn(key));
            for (const tr of [head.children[0], ...body.children])
                for (let i = 0; i < displayed.length; i++) tr.children[i].hidden = !visible(displayed[i]);
        };
        for (const [value, title] of modes) {
            const button = node("button", { text: title, attributes: { type: "button", "data-progression-view": value },
                onClick: () => apply(value) });
            buttons.set(value, button);
            group.append(button);
        }
        controls.append(group);
        apply("class");
    } else if (displayed.some(key => !focused.has(key))) {
        const extended = node("input", { attributes: { type: "checkbox", "aria-label": "Show all progression columns" } });
        extended.addEventListener("change", () => wrap.classList.toggle("is-expanded", extended.checked));
        controls.append(node("label", { className: "native-class-columns-toggle" }, extended,
            node("span", { text: "Show all columns" })));
    }
    if (controls.children.length) sectionNode.append(controls);
    sectionNode.append(scrollHelp, wrap);
    if (artisticQualifications) sectionNode.append(artisticQualifications);
    if (artistic) sectionNode.append(artistic);
    if (!presentation) {
        const seriesFor = key => ({ name: expandedName(key),
            points: rows.filter(row => Number.isFinite(row[key])).map(row => ({ x: row.level, y: row[key] })) });
        // The field map selects presentation groups, not values or level thresholds.
        for (const [title, keys] of [["Invocation progression", ["invocationsElectiveTotal"]],
            ["Pact Magic progression", ["pactSlots", "pactSlotLevel"]]]) {
            const chart = renderProgressionChart(title, keys.map(seriesFor));
            if (chart) sectionNode.append(chart);
        }
    }
    if (splitViews && slotsPublished) sectionNode.append(node("p", { className: "native-class-help", text:
        "Spell slot progression by spell level uses the published class contribution. Slot columns show the spell level, not the character level." }));
    if (!splitViews && slotsPublished) {
        const slots = node("details", { className: "native-class-disclosure" },
            node("summary", { text: "Spell slot progression by spell level" }));
        const spellTable = node("table", { className: "native-class-table native-class-spell-table" });
        spellTable.append(node("thead", {}, node("tr", {},
            node("th", { text: "Level", attributes: { scope: "col" } }),
            ...Array.from({ length: 9 }, (_, index) => node("th", {
                text: String(index + 1), attributes: { scope: "col", "aria-label": `Spell level ${index + 1}` }
            })))));
        const spellBody = node("tbody");
        for (const row of rows) {
            const counts = row.spellSlotsBySpellLevel;
            spellBody.append(node("tr", {},
                node("th", { text: row.level, attributes: { scope: "row" } }),
                ...Array.from({ length: 9 }, (_, index) => node("td", {
                    text: Array.isArray(counts) && Number.isInteger(counts[index]) && counts[index] > 0
                        ? counts[index] : "—"
                }))));
        }
        spellTable.append(spellBody);
        slots.append(node("p", { className: "native-class-help", text:
            "Columns 1–9 represent spell levels. A dash means no slots at that level." }));
        slots.append(node("div", { className: "native-class-table-scroll", attributes: {
            role: "region", tabindex: "0", "aria-label": "Spell slots by spell level and class level"
        } }, spellTable));
        sectionNode.append(slots);
    }
    if (presentation) {
        // Use the existing family model for published table shapes and the same
        // scrollable table treatment as first-party advancement. Do not fill missing statistics.
        if (!presentation.tables.length) sectionNode.append(node("p", { className: "native-class-help",
            text: "The source supplies no published numerical advancement table." }));
        for (const surface of presentation.tables) {
            const published = node("table", { className: "native-class-table" });
            published.append(node("caption", { text: surface.title }), node("thead", {}, node("tr", {},
                ...surface.columns.map(column => node("th", { attributes: { scope: "col" } }, renderValue(column.label))))));
            const publishedBody = node("tbody");
            for (const row of surface.rows) publishedBody.append(node("tr", {}, ...row.map((value, index) =>
                node(surface.columns[index]?.key === "level" ? "th" : "td", {
                    attributes: surface.columns[index]?.key === "level" ? { scope: "row" } : {} },
                    value === undefined || value === null ? "—" : renderValue(value)))));
            published.append(publishedBody);
            sectionNode.append(node("div", { className: "native-class-table-scroll", attributes: {
                role: "region", tabindex: "0", "aria-label": surface.title } }, published));
        }
        return { sectionNode, levelRows };
    }
    const detail = node("details", { className: "native-class-disclosure" },
        node("summary", { text: "Complete advancement data" }));
    for (const row of rows) {
        const fields = Object.fromEntries(Object.entries(row).filter(([key]) => key !== "level"));
        detail.append(node("details", { className: "native-class-level-data" },
            node("summary", { text: `Level ${row.level}` }), renderValue(fields)));
    }
    sectionNode.append(detail);
    return { sectionNode, levelRows };
}

function renderFeature(id, level, firstLevel, inline, getRule, hrefForRule, renderValue, registerLabel,
    reference = null, lifecycle = null) {
    const inlineFeature = inline.get(id);
    const summary = node("summary", { text: reference?.name || inlineFeature?.name || featureName(id) });
    registerLabel(id, summary);
    const card = node("details", { className: "native-class-feature",
        attributes: { id: featureAnchor(id, level, firstLevel) } }, summary);
    const content = node("div", { className: "native-class-feature-content" });
    const current = () => !lifecycle || (lifecycle.isCurrent() && card.isConnected);
    if (reference?.gainSubclassFeature) content.append(node("p", { text: "Subclass feature acquisition." }));
    if (inlineFeature) {
        if (inlineFeature.description) content.append(...ruleParagraphs(inlineFeature.description, node));
        if (inlineFeature.mechanics !== undefined) content.append(renderValue(inlineFeature.mechanics));
    } else if (getRule) {
        content.append(node("p", { className: "native-class-help", text: "Expand to load the authoritative feature definition." }));
        let requested = false;
        card.addEventListener("toggle", () => {
            if (!card.open || requested || !current()) return;
            requested = true;
            const wasConnected = card.isConnected === true;
            const requestCurrent = () => current() && (!wasConnected || card.isConnected);
            Promise.resolve().then(() => getRule(id)).then(result => {
                if (!requestCurrent()) return;
                const rule = result?.rule;
                if (!rule || (!reference && rule.id !== id)) throw new Error("The requested feature was not returned.");
                const featureDefinition = rule.definition?.definition ?? rule.definition;
                content.replaceChildren();
                if (featureDefinition?.description) content.append(...ruleParagraphs(featureDefinition.description, node));
                if (reference?.gainSubclassFeature) content.append(node("p", { text: "Subclass feature acquisition." }));
                if (reference && featureDefinition?.entries !== undefined) content.append(renderValue(featureDefinition.entries));
                if (featureDefinition && typeof featureDefinition === "object") {
                    const other = Object.fromEntries(Object.entries(featureDefinition)
                        .filter(([key]) => key !== "description" && (!reference || key !== "entries")));
                    const metadataKeys = new Set(["id", "name", "kind", "parentClass", "classLevel",
                        "alpha", "alphaVersion", "rulesStatus", "selectionStatus", "sourcePackage"]);
                    const mechanics = Object.fromEntries(Object.entries(other).filter(([key]) => !metadataKeys.has(key)));
                    const metadata = Object.fromEntries(Object.entries(other).filter(([key]) => metadataKeys.has(key)));
                    if (Object.keys(mechanics).length) {
                        if (reference) content.append(node("details", { className: "native-class-technical-details" },
                            node("summary", { text: "Additional source and feature data" }), renderValue(mechanics)));
                        else content.append(renderValue(mechanics));
                    }
                    if (Object.keys(metadata).length) content.append(node("details", { className: "native-class-technical-details" },
                        node("summary", { text: "Additional feature data" }), renderValue(metadata)));
                }
                content.append(node("a", { text: "View full feature reference", className: "native-class-rule-link", attributes: { href: hrefForRule(rule.id) } }));
            }).catch(() => {
                if (!requestCurrent()) return;
                requested = false;
                content.replaceChildren(node("p", { text: reference
                    ? "Feature relationship unavailable. Close and reopen to retry." :
                    "Feature definition unavailable. Close and reopen to retry, or open the full rule." }));
                if (!reference) content.append(node("a", { text: "View full feature reference", className: "native-class-rule-link", attributes: { href: hrefForRule(id) } }));
            });
        });
    }
    if (reference && !getRule) content.append(node("p", { text: "Feature retrieval unavailable in this reading context." }));
    if (!inlineFeature && !reference) {
        content.append(node("a", { text: "View full feature reference", className: "native-class-rule-link", attributes: { href: hrefForRule(id) } }));
    }
    card.append(content, node("a", { className: "native-class-table-return", text: "Back to advancement", attributes: { href: "#native-class-progression" } }));
    return card;
}

function renderFeatures(rows, inline, renderValue, hrefForRule, getRule, firstLevel, registerLabel,
    presentation = null, lifecycle = null) {
    const sectionNode = section("native-class-features", "Features by level");
    const groups = node("div", { className: "native-class-feature-levels" });
    const actions = node("div", { className: "wiki-disclosure-actions" });
    for (const [title, open] of [["Expand all features", true], ["Collapse all features", false]]) actions.append(node("button", {
        text: title, attributes: { type: "button" }, onClick: () => {
            for (const disclosure of groups.querySelectorAll(".native-class-feature-level,.native-class-feature")) disclosure.open = open;
        }
    }));
    const used = new Set();
    const grouped = new Map();
    const featureCards = new Map();
    const featureLevels = new Map();
    for (const row of rows) {
        for (const id of row.featureGrants ?? []) {
            // A feature can be granted at more than one level; each occurrence
            // must be independently visible even though the native ID is shared.
            if (!grouped.has(row.level)) grouped.set(row.level, []);
            if (!grouped.get(row.level).includes(id)) grouped.get(row.level).push(id);
            featureLevels.set(featureAnchor(id, row.level, firstLevel), row.level);
            used.add(id);
        }
    }
    for (const feature of inline.values()) {
        if (used.has(feature.id)) continue;
        if (!grouped.has(feature.classLevel ?? "Other")) grouped.set(feature.classLevel ?? "Other", []);
        grouped.get(feature.classLevel ?? "Other").push(feature.id);
        featureLevels.set(featureAnchor(feature.id, feature.classLevel ?? "Other", firstLevel),
            feature.classLevel ?? "Other");
        used.add(feature.id);
    }
    for (const row of rows) {
        if ((row.improvements?.length || relatedFeatures(row).length) && !grouped.has(row.level)) {
            grouped.set(row.level, []);
        }
    }
    // A compact linked index is a reading aid. Preserve distinct grant
    // occurrences rather than inferring that equal names are the same rule.
    const index = node("section", { className: "native-class-feature-index" },
        node("h4", { text: "Feature index" }));
    const indexList = node("div", { className: "native-class-feature-index-list" });
    for (const [level, ids] of [...grouped].sort(([left], [right]) =>
        (typeof left === "number" ? left : Infinity) - (typeof right === "number" ? right : Infinity))) {
        const list = node("div", { className: "native-class-feature-list" });
        const indexRow = node("div", { className: "native-class-feature-index-row" },
            node("strong", { text: typeof level === "number" ? "Level " + level : String(level) }));
        const indexLinks = node("div", { className: "native-class-feature-index-links" });
        for (const id of ids) {
            const entry = node("a", { text: featureName(id), attributes: {
                href: "#" + featureAnchor(id, level, firstLevel) } });
            registerLabel(id, entry);
            indexLinks.append(entry);
            const card = renderFeature(id, level, firstLevel, inline, getRule, hrefForRule, renderValue, registerLabel,
                presentation?.features.get(id), lifecycle);
            featureCards.set(featureAnchor(id, level, firstLevel), card);
            list.append(card);
        }
        const row = rows.find(item => item.level === level);
        const related = relatedFeatureLinks(row, hrefForRule);
        if (related.length) {
            list.append(node("div", { className: "native-class-related-features" },
                node("strong", { text: "Related features" }), ...related));
            indexLinks.append(...relatedFeatureLinks(row, hrefForRule));
        }
        if (!indexLinks.children.length && row?.improvements?.length) {
            indexLinks.append(node("a", { text: "Feature improvements", attributes: {
                href: "#native-class-features-level-" + level } }));
        }
        if (indexLinks.children.length) {
            indexRow.append(indexLinks);
            indexList.append(indexRow);
        }
        if (row?.improvements?.length) {
            list.append(node("div", { className: "native-class-level-improvements" },
                node("strong", { text: "Feature improvements" }), renderValue(row.improvements)));
        }
        const preview = node("span", { className: "native-class-level-feature-preview" });
        if (!ids.length) preview.textContent = relatedFeatures(row).map(feature => feature.name).join(" · ") || "Feature improvements";
        ids.forEach((id, index) => {
            if (index) preview.append(document.createTextNode(" · "));
            const name = node("span", { text: featureName(id) });
            registerLabel(id, name);
            preview.append(name);
        });
        const levelGroup = node("details", { className: "native-class-feature-level", attributes: {
            "data-class-level": level,
            ...(Number.isInteger(level) ? { id: `native-class-features-level-${level}` } : {})
        } },
            node("summary", {}, node("strong", { text: typeof level === "number" ? `Level ${level}` : String(level) }),
                preview),
            list);
        if (!groups.children.length) levelGroup.open = true;
        groups.append(levelGroup);
    }
    if (!grouped.size) sectionNode.append(node("p", { text: "No level-linked features are present in this class definition." }));
    else {
        if (indexList.children.length) {
            index.append(indexList);
            sectionNode.append(index);
        }
        sectionNode.append(actions, groups);
    }
    return { sectionNode, groups, featureCards, featureLevels };
}


function renderOther(definition, renderValue) {
    const extra = Object.entries(definition).filter(([key]) => !SPECIAL_FIELDS.has(key) && !key.startsWith("_"));
    if (!extra.length && !definition.startingEquipment && !definition.playtestMode
        && !definition.sourcePackage && !definition.separateGrants) return null;
    const disclosure = node("details", { className: "native-class-disclosure" },
        node("summary", { text: "Additional class rules and data" }));
    if (definition.playtestMode) disclosure.append(node("p", { text: `Playtest mode: ${valueLabel(definition.playtestMode)}` }));
    if (definition.sourcePackage) disclosure.append(node("p", { text: `Content source: ${definition.sourcePackage}` }));
    if (definition.startingEquipment !== undefined) disclosure.append(node("section", {},
        node("h4", { text: "Starting equipment" }), renderValue(definition.startingEquipment)));
    if (definition.separateGrants !== undefined) disclosure.append(node("section", {},
        node("h4", { text: "Complete separate grant rules" }), renderValue(definition.separateGrants)));
    for (const [key, value] of extra) {
        disclosure.append(node("section", {}, node("h4", { text: label(key) }), renderValue(value)));
    }
    return disclosure;
}

/**
 * Render a native class without supplying inferred rules or assuming a fixed
 * number of class customization pillars. `getRule` is called on demand only.
 */
/** Render a native class using its own progression and linked feature records. */
export function renderNativeClass(rule, {
    renderValue, hrefForRule = id => `/rules/${encodeURIComponent(id)}`,
    getRule = null, searchRules = null, catalogFingerprint = null,
    presentation = null, context = null, lifecycle = null, additionalSections = [], rulesetId = context?.rulesetId
} = {}) {
    if (!rule || (rule.kind !== "class" && !(presentation && rule.kind === "subclass")) || !rule.definition) throw new Error("A native class rule is required.");
    if (typeof renderValue !== "function") throw new Error("A safe native-value renderer is required.");
    installStyles();
    // Rules Core's private reference API includes the complete native entity
    // object in `rule.definition`; direct fixtures may already be normalized.
    const definition = rule.definition?.definition && typeof rule.definition.definition === "object"
        ? rule.definition.definition : rule.definition;
    const rows = presentation ? presentation.rows : Array.isArray(definition.progression) ? definition.progression
        .filter(row => row && Number.isInteger(row.level))
        .sort((a, b) => a.level - b.level) : [];
    const inline = new Map((Array.isArray(definition.inlineFeatures) ? definition.inlineFeatures : [])
        .filter(feature => feature && typeof feature.id === "string")
        .map(feature => [feature.id, feature]));
    const root = node("div", { className: "native-class-reference" });
    const returnState = createClassReturnState(root, { classId: rule.id, fingerprint: catalogFingerprint, context, lifecycle });
    const classSnapshot = context ? readingKey(context, rule.id, "class") : null;
    root.nativeClassReadingKey = classSnapshot;
    root.addEventListener("native-class-section-ready", () => returnState.restore());
    const current = () => !lifecycle || (lifecycle.isCurrent() && root.isConnected);
    const header = node("header", { className: "native-class-header" },
        node("span", { className: "native-class-eyebrow", text: presentation?.kind === "subclass" ? "Subclass" : "Base class" }),
        node("h2", { text: rule.name }));
    if (definition.description) header.append(node("p", { text: definition.description }));
    if (definition.rulesStatus) header.append(node("p", { className: "native-class-status", text:
        `Rules status: ${valueLabel(definition.rulesStatus)}${definition.alphaVersion ? ` · Alpha ${definition.alphaVersion}` : ""}` }));
    const overview = node("section", { className: "native-class-section", attributes: { id: "native-class-overview" } }, header);
    const traits = renderSummary(definition, presentation, renderValue);
    const firstLevel = new Map();
    for (const row of rows) for (const id of row.featureGrants ?? []) {
        if (!firstLevel.has(id)) firstLevel.set(id, row.level);
    }
    const featureLabelNodes = new Map();
    const registerLabel = (id, element) => {
        if (presentation?.features.has(id)) element.textContent = presentation.features.get(id).name;
        else if (inline.get(id)?.name) element.textContent = inline.get(id).name;
        else if (catalogFingerprint && getRule && !presentation) element.textContent = "Loading feature…";
        if (!featureLabelNodes.has(id)) featureLabelNodes.set(id, []);
        featureLabelNodes.get(id).push(element);
    };
    const ruleRequests = new Map();
    const loadRule = getRule && (id => {
        if (!ruleRequests.has(id)) {
            const wasConnected = root.isConnected === true;
            const request = Promise.resolve().then(() => getRule(id)).then(response => {
                if (!current() || (wasConnected && !root.isConnected)) throw new Error("Class reading context changed.");
                if (catalogFingerprint && response?.fingerprint !== catalogFingerprint) {
                    throw new Error("The native ruleset changed while this class was open.");
                }
                // Resolve feature labels from the same snapshot as the class.
                // The visible feature panels also hydrate these labels in
                // bounded batches; opening a definition reuses the cached read.
                if (response?.rule?.id === id && typeof response.rule.name === "string") {
                    for (const element of featureLabelNodes.get(id) ?? []) {
                        element.textContent = response.rule.name;
                    }
                }
                return response;
            });
            ruleRequests.set(id, request);
            request.catch(() => ruleRequests.delete(id));
        }
        return ruleRequests.get(id);
    });
    const features = renderFeatures(rows, inline, renderValue, hrefForRule, loadRule, firstLevel, registerLabel, presentation, lifecycle);
    const artisticSystem = loadRule && typeof definition.artisticExpressionRuleId === "string"
        ? { id: definition.artisticExpressionRuleId, classId: rule.id, getRule: loadRule, fingerprint: catalogFingerprint,
            onSchedule(source, schedules) {
                const schedule = node("section", { className: "native-class-scheduled-features" },
                    node("h4", { text: "Scheduled artistic advancement" }),
                    ...schedules.map(([key, title]) => node("p", { text: title + ": " + source[key].join(", ") })),
                    ...(typeof source.description === "string" ? ruleParagraphs(source.description, node) : []),
                    node("a", { text: "Full artistic advancement rules", attributes: { href: hrefForRule(definition.artisticExpressionRuleId) } }));
                features.sectionNode.append(schedule);
            } } : null;
    const progression = renderProgression(rows, renderValue, firstLevel, registerLabel, hrefForRule, presentation, artisticSystem);
    if (!presentation && rulesetId === "first-party-001" && catalogFingerprint && loadRule) {
        const id = "rule.general-feat-progression";
        void loadRule(id).then(envelope => {
            const record = envelope?.rule?.definition;
            const schedule = record?.definition;
            const limit = schedule?.maximumCharacterLevel;
            if (envelope?.rule?.id !== id || envelope.rule.kind !== "ruleChapter" ||
                record?.id !== id || record.kind !== "ruleChapter" ||
                !Number.isInteger(limit) || limit < 1 || limit > 20 ||
                !Array.isArray(schedule.segments) || schedule.segments.length < 1 ||
                schedule.segments.length > 20) return;
            const levels = [];
            let level = 0;
            for (const segment of schedule.segments) {
                const interval = segment?.interval;
                const count = segment?.opportunities;
                if (!Number.isInteger(interval) || interval < 1 || interval > limit ||
                    !Number.isInteger(count) || count < 1 || count > limit ||
                    level + interval * count > limit) return;
                for (let i = 0; i < count; i++) levels.push(level += interval);
            }
            progression.sectionNode.append(node("section", {
                className: "native-class-scheduled-features", attributes: { "data-general-feat-progression": "true" }
            }, node("h4", { text: "General feats (character level)" }),
            node("p", { text: `Total character levels: ${levels.join(", ")}. Use this schedule when playing with shared general feats, not in addition to a class's Ability Score Improvement schedule.` }),
            node("a", { text: "General Feat Progression rules", attributes: { href: hrefForRule(id) } })));
        }).catch(() => { /* Older or unavailable Core snapshots do not publish the rule. */ });
    }

    // A progression link must reveal its destination before the browser follows
    // the fragment. Otherwise the anchor sits inside two closed <details> and
    // the click appears to do nothing. Keep the native anchor behavior intact.
    progression.sectionNode.addEventListener("click", event => {
        const link = event.target?.closest?.("a.native-class-feature-short");
        if (!link) return;
        const target = link.getAttribute("href")?.slice(1);
        if (!features.featureCards.has(target)) return;
        const level = features.featureLevels.get(target);
        const group = [...features.groups.children].find(item =>
            item.getAttribute("data-class-level") === String(level));
        if (group) group.open = true;
        const card = features.featureCards.get(target);
        if (card) card.open = true;
        for (const [itemLevel, row] of progression.levelRows ?? []) {
            row.classList.toggle("is-selected", itemLevel === String(level));
        }
        for (const entry of features.groups.children) {
            entry.classList.toggle("is-selected", entry === group);
        }
    });
    const customization = presentation ? null : renderClassCustomizations(definition, {
        node, renderValue, hrefForRule, getRule: loadRule, fallbackFields: CUSTOMIZATION_FIELDS,
        classId: rule.id, fingerprint: catalogFingerprint,
        onOptionsRendered: () => queueMicrotask(returnState.restore),
        maximumClassLevel: rows.length ? rows.at(-1).level :
            (Array.isArray(definition.levelRange) ? definition.levelRange[1] : null),
        discoverOptions: searchRules && loadRule ? (category, referencedIds = null) => discoverOwnedOptions(category, rule.id, {
            searchRules, getRule: loadRule, fingerprint: catalogFingerprint, referencedIds
        }) : null
    });
    const grants = definition.separateGrants && typeof definition.separateGrants === "object"
        ? node("aside", { className: "native-class-rules-note", attributes: { id: "native-class-resource-notes" } },
            node("h3", { text: "Spellcasting and resource notes" }),
            ...(definition.separateGrants.automaticEldritchBlast === true ? [node("p", { text:
                "Eldritch Blast is granted separately from ordinary cantrips." })] : []),
            ...(definition.separateGrants.mysticArcanumSeparate === true ? [node("p", { text:
                "Mystic Arcanum is separate from Pact Magic slots." })] : []),
            ...(definition.separateGrants.pactMagicSlotsRecover === "short-or-long-rest" ? [node("p", { text:
                "Pact Magic slots recover on a Short or Long Rest." })] : [])) : null;
    const systems = customization?.classWikiSystems ?? [];
    const systemLabel = panel => classSystemLabel(panel.classWikiSystem);
    if (systems.length) {
        const cards = node("div", { className: "native-class-overview-cards" });
        // Category-level explanatory copy describes the presentation hierarchy;
        // all individual options and mechanics remain Core records.
        const roles = {
            patron: ["patron", "Your supernatural source, granting signature abilities and spell access."],
            pact: ["pact", "The nature of your supernatural agreement and the abilities it provides."],
            invocation: ["invocation", "Individual capabilities acquired through the terms of your Pact."],
            "artistic-expression": ["art", "Your chosen artistic discipline determines your foundational artistic abilities, associated training, and Casting Method."],
            specialization: ["specialization", "A subdivision of your Expression with a distinct progression and playstyle."],
            technique: ["technique", "Elective traits that customize your capabilities without defining your progression path."]
        };
        const card = (title, question, category, href, action) => {
            const [symbol, explanation] = roles[category] ?? ["reference", "Explore this class customization system."];
            return node("article", { className: "native-class-overview-card" },
                node("span", { className: "native-class-choice-symbol symbol-" + symbol, attributes: { "aria-hidden": "true" } }),
                node("h3", { text: title }),
                node("p", { className: "native-class-overview-question", text: question }),
                node("p", { className: "native-class-overview-explanation", text: explanation }),
                action ? node("a", { className: "native-class-explore", text: action, attributes: { href } }) :
                    node("p", { className: "native-class-explore-note", text: "Found within each Artistic Expression." }));
        };
        for (const panel of systems) {
            const meta = panel.classWikiSystem, href = "#" + panel.getAttribute("id");
            const title = ({ patron:"Patron", pact:"Pact", "artistic-expression":"Artistic Expression" })[meta.category] ?? systemLabel(panel);
            cards.append(card(title, meta.description, meta.category, href,
                meta.category === "artistic-expression" ? "Explore Expressions, Specializations and Techniques" : "Explore " + systemLabel(panel)));
            if (meta.category === "artistic-expression") {
                cards.append(card("Artistic Specializations", "Which path do you follow?",
                    "specialization", href, null));
                cards.append(card("Artistic Techniques", "How do you customize your art?",
                    "technique", href, null));
            }
        }
        overview.append(cards);
    }
    // Design-selected presentation references, checked against the current
    // grants. Resolve names and descriptions rather than copying rule prose.
    const overviewFeatureRoles = rule.id === "class.bard" && definition.artisticExpressionRuleId ? [
        ["class-feature.bard.bardic-inspiration-level-1", "star"],
        ["class-feature.bard.restorative-expression", "heart"],
        ["class-feature.bard.spellcasting", "wand"]
    ] : [];
    const featured = overviewFeatureRoles.filter(([id]) => firstLevel.has(id));
    if (featured.length && loadRule && catalogFingerprint) {
        const summary = node("section", { className: "native-class-overview-features" },
            node("h3", { text: "The power of artistic expression" }));
        const slots = featured.map(([id, symbol]) => {
            const item = node("article", { className: "native-class-overview-feature", attributes: { "data-feature-id": id } });
            item.hidden = true;
            summary.append(item);
            return { id, symbol, item };
        });
        summary.hidden = true;
        overview.append(summary);
        Promise.resolve().then(() => Promise.all(slots.map(async ({id, symbol, item}) => {
            try {
                const envelope = await loadRule(id);
                const record = envelope?.rule;
                const outer = record?.definition;
                const source = outer?.definition ?? outer;
                if (record?.id !== id || !["class-feature", "classFeature"].includes(record.kind) ||
                    (outer?.parentClass ?? source?.parentClass) !== rule.id ||
                    typeof record.name !== "string" || typeof source?.description !== "string") return;
                item.append(node("span", { className: "native-class-choice-symbol symbol-" + symbol, attributes: { "aria-hidden": "true" } }),
                    node("div", {}, node("a", { text: record.name, attributes: { href: "#" + featureAnchor(id, firstLevel.get(id), firstLevel) } }),
                        node("p", { text: source.description })));
                item.hidden = false;
                summary.hidden = false;
            } catch { /* The feature index remains available; never invent a summary. */ }
        })));
    }
    overview.append(traits);
    const navigation = node("nav", { className: "native-class-navigation", attributes: { "aria-label": "Class sections" } });
    navigation.append(node("strong", { className: "wiki-class-nav-name", text: rule.name }));
    const mobileSections = node("select", { className: "wiki-mobile-section-select", attributes: { "aria-label": "Class section" } });
    const sectionLinks = [];
    const contents = [overview, progression.sectionNode, features.sectionNode, customization, grants, ...additionalSections].filter(Boolean);
    const pageEntries = contents.flatMap(item => {
        const id = item.getAttribute("id") || "native-class-customization";
        const fullHeading = item.querySelector?.("h3")?.textContent || item.children[0]?.textContent;
        const heading = item === overview ? "Overview" : ({ "Class customization": "Options",
            "Class advancement": "Advancement", "Spellcasting and resource notes": "Resources",
            "Features by level": "Class Features" })[fullHeading] || fullHeading;
        if (item !== customization || !systems.length) return [{ id, heading }];
        return [...systems.map(panel => ({ id: panel.getAttribute("id"), heading: systemLabel(panel) })),
            // Keep the aggregate route for existing bookmarks and additional class-specific rules.
            { id, heading: "All options" }];
    });
    for (const { id, heading } of pageEntries) {
        const link = node("a", { text: heading, attributes: { href: "#" + id } });
        sectionLinks.push(link);
        navigation.append(link);
        mobileSections.append(node("option", { text: heading, attributes: { value: id } }));
    }
    mobileSections.addEventListener("change", () => {
        sectionLinks.find(link => link.getAttribute("href") === `#${mobileSections.value}`)?.click();
    });
    navigation.append(mobileSections);
    const notes = Array.isArray(definition.referenceNotes) ? definition.referenceNotes.filter(note => typeof note === "string") : [];
    if (notes.length) overview.append(node("aside", { className: "native-class-rules-note" },
        ...notes.flatMap(note => ruleParagraphs(note, node))));
    const page = node("div", { className: "native-class-subwiki-page" }, ...contents);
    root.append(node("div", { className: "native-class-subwiki-layout" }, navigation, page));
    const playtestNotes = Array.isArray(definition.playtestNotes) ? definition.playtestNotes.filter(note => typeof note === "string") : [];
    if (playtestNotes.length) overview.append(node("aside", { className: "wiki-playtest-notes" },
        node("h3", { text: "Playtest notes" }), ...playtestNotes.flatMap(note => ruleParagraphs(note, node))));
    // Hosted shell navigation may intercept ordinary # links and rebuild the
    // entire detail pane. Handle in-class fragments locally, before bubbling,
    // preserving expanded disclosures and filtered options. Full-rule links
    // retain their normal router behavior.
    const localTargets = new Map();
    for (const item of contents) {
        const id = item.getAttribute("id");
        if (id) localTargets.set(id, item);
    }
    for (const system of systems) localTargets.set(system.getAttribute("id"), system);
    for (const [id, card] of features.featureCards) localTargets.set(id, card);
    for (const group of features.groups.children) {
        const id = group.getAttribute("id");
        if (id) localTargets.set(id, group);
    }
    let featureNamesRequested = false;
    const hydrateFeatureNames = async () => {
        if (featureNamesRequested || !catalogFingerprint || !loadRule || presentation) return;
        featureNamesRequested = true;
        const ids = [...featureLabelNodes.keys()].filter(id => !inline.has(id));
        for (let start = 0; start < ids.length; start += 6) {
            if (!current()) return;
            await Promise.all(ids.slice(start, start + 6).map(async id => {
                try {
                    const envelope = await loadRule(id);
                    if (envelope?.rule?.id !== id || typeof envelope.rule.name !== "string" || !envelope.rule.name.trim())
                        throw new Error("Invalid feature reference.");
                } catch {
                    if (!current()) return;
                    for (const label of featureLabelNodes.get(id) ?? []) label.textContent = id + " (reference unavailable)";
                }
            }));
        }
    };
    const showPanel = id => {
        const selectedSystem = systems.find(panel => panel.getAttribute("id") === id);
        const active = selectedSystem ? customization : contents.find(item => item.getAttribute("id") === id);
        if (!active) return false;
        for (const item of contents) item.hidden = item !== active;
        if (customization) {
            for (const child of customization.children) child.hidden = Boolean(selectedSystem && child !== selectedSystem && child !== customization.children[0]);
            if (customization.children[0]) customization.children[0].textContent = selectedSystem ? systemLabel(selectedSystem) : "Class customization";
            if (selectedSystem) selectedSystem.open = true;
        }
        for (const link of sectionLinks) {
            if (link.getAttribute("href") === "#" + id) link.setAttribute("aria-current", "location");
            else link.removeAttribute?.("aria-current");
        }
        mobileSections.value = id;
        if (id === "native-class-progression" || id === "native-class-features")
            Promise.resolve().then(hydrateFeatureNames);
        return true;
    };
    root.showNativeClassOverview = () => showPanel("native-class-overview");
    showPanel("native-class-overview");
    const revealFragment = id => {
        if (!current()) return false;
        const target = localTargets.get(id);
        if (!target) return false;
        const sectionId = id.startsWith("native-class-feature") ? "native-class-features" : id;
        if (!showPanel(sectionId)) return false;
        const level = features.featureLevels.get(id) ??
            (target.className?.includes("native-class-feature-level") ? Number(target.getAttribute("data-class-level")) : undefined);
        if (level !== undefined) {
            for (const [rowLevel, row] of progression.levelRows ?? [])
                row.classList.toggle("is-selected", rowLevel === String(level));
            for (const group of features.groups.children)
                group.classList.toggle("is-selected", group.getAttribute("data-class-level") === String(level));
            const group = [...features.groups.children].find(item =>
                item.getAttribute("data-class-level") === String(level));
            if (group) group.open = true;
            target.open = true;
        } else if (target.className?.includes("native-class-feature-level")) {
            target.open = true;
        }
        scrollNativeClassTarget(target);
        target.setAttribute("tabindex", "-1");
        target.focus?.({ preventScroll: true });
        return true;
    };
    root.revealNativeClassFragment = revealFragment;
    root.addEventListener("click", event => {
        if ((event.button ?? 0) !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.target?.closest?.('a[href^="#native-class-"]');
        const fragment = link?.getAttribute("href")?.slice(1);
        if (!fragment || !localTargets.has(fragment)) return;
        event.preventDefault();
        event.stopPropagation();
        // pushState does not dispatch hashchange, preventing the host's fragment
        // router from remounting this class. Preserve the URL for deep linking.
        if (typeof window !== "undefined" && window.history?.pushState) {
            const url = `${window.location.pathname}${window.location.search}#${fragment}`;
            const state = { ...(window.history.state ?? {}), rulesWikiClassView: rule.id,
                rulesWikiClassSnapshot: classSnapshot };
            // Mark the preceding entry too, so Back to the unfragmented class
            // can be handled without remounting the still-open reference.
            if (window.history.state?.rulesWikiClassView !== rule.id ||
                (window.history.state?.rulesWikiClassSnapshot ?? null) !== classSnapshot)
                window.history.replaceState(state, "", window.location.href);
            if (window.location.hash !== `#${fragment}`)
                window.history.pushState(state, "", url);
        }
        revealFragment(fragment);
    }, true);
    if (typeof window !== "undefined" && window.location?.hash?.startsWith("#native-class-")) {
        try {
            const requested = decodeURIComponent(window.location.hash.slice(1));
            queueMicrotask(() => revealFragment(requested));
        } catch { /* Invalid fragment is not a class reference. */ }
    }
    if (returnState.restored) queueMicrotask(returnState.restore);
    const other = presentation ? null : renderOther(definition, renderValue);
    if (other) overview.append(other);
    return root;
}
