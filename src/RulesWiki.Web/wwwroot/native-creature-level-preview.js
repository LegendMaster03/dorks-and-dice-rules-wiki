import { element } from "./ui.js";

const ac = [["Base", "ac.base"], ["Standard", "ac.normal"], ["Touch", "ac.touch"],
    ["Flat-Footed", "ac.flat-footed"], ["Exposed Touch", "ac.touch-flat-footed"]];
const abilities = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"];
const saves = [...abilities, "fortitude", "reflex", "will"];
const title = s => String(s).replace(/-/g," ").replace(/^./,c=>c.toUpperCase());
const stat = (result, key) => result.values?.[key]?.value ?? "—";
const signed = n => typeof n === "number" && n >= 0 ? "+" + n : String(n ?? "—");
function facts(rows) {
    return element("dl", { className: "row mb-2" }, rows.flatMap(([label, value]) => [
        element("dt", { className: "col-5", text: label }),
        element("dd", { className: "col-7", text: String(value) })
    ]));
}
export function renderNativeCreatureLevelPreview(reader, rule) {
    const section = element("section", { className: "rw-statblock" },
        element("h2", { text: rule.name }),
        element("p", { text: "Presets suggest a total level; you can change it. NPC class allocation is not available in this preview." }));
    if (typeof reader?.creatureReference !== "function") {
        section.append(element("p", { text: "The current Rules Core connection does not expose this preview." }));
        return section;
    }
    const min = 1, max = 20;
    const preset = element("select", { className: "form-select form-select-sm" });
    const input = element("input", { type: "number", attributes: { min, max, step: 1, required: "" },
        className: "form-control form-control-sm" });
    input.value = "1";
    const output = element("div", { attributes: { role: "status" } });
    output.setAttribute("aria-live","polite");
    const form = element("form", { className: "d-flex flex-wrap gap-2 align-items-end mb-3" },
        element("label", {}, "Preset", preset), element("label", {}, "Total level", input),
        element("button", { type: "submit", className: "btn btn-primary btn-sm", text: "Preview" }));
    const custom = element("option", { value: "", text: "Custom level" });
    preset.append(custom);
    section.append(form, output);
    let requestId = 0;
    let available = [];
    async function load() {
        const id = ++requestId;
        const level = Number(input.value);
        if (!Number.isInteger(level) || level < min || level > max) {
            output.textContent = "Enter a whole level from 1 to 20.";
            return;
        }
        output.textContent = "Loading statblock…";
        try {
            const response = await reader.creatureReference(rule.id, level);
            if (id !== requestId) return;
            available = response.presets.filter(x => typeof x.id === "string" && typeof x.name === "string"
                && Number.isInteger(x.totalLevel) && x.totalLevel >= min && x.totalLevel <= max);
            const choice = available.find(x => x.id === preset.value && x.totalLevel === level);
            preset.replaceChildren(custom, ...available.map(x => element("option", { value: x.id,
                text: x.name + " (level " + x.totalLevel + ")" })));
            preset.value = choice?.id ?? "";
            const result = response.preview;
            const attacks = (result.naturalAttackAccuracy ?? []).map(a => {
                const damage = (result.naturalAttackProfiles ?? []).find(p => p.profileId === a.profileId);
                const rolls = (damage?.damageDice ?? []).map(d => d.count + "d" + d.faces +
                    (d.staticModifier ? signed(d.staticModifier) : "") + " " + d.damageTypeId);
                return element("li", { text: title(a.profileId) + " " + signed(a.modifier) +
                    (damage?.reachFeet ? ", reach " + damage.reachFeet + " ft." : "") +
                    (rolls.length ? ", " + rolls.join(", ") : "") });
            });
            const powers = (result.levelAbilities ?? []).map(a => {
                const effect = a.damageDice ? a.damageDice + "d" + a.damageDieFaces + " " + a.damageTypeId
                    : "push " + a.pushFeet + " ft.";
                return element("li", { text: title(a.id) + ": " + a.lengthFeet + "-ft. " + a.shape +
                    ", " + title(a.saveId) + " DC " + a.saveDc + ", " + effect +
                    " (combat execution not live)" });
            });
            output.replaceChildren(element("h3", { text: "Level " + level }),
                facts([["Size", title((result.sizeId ?? "—").replace(/^size\./,""))],
                    ["Hit points", stat(result,"hit-points.maximum")],
                    ["Walk", stat(result,"movement.walk")],
                    ...(typeof result.values?.["movement.fly"]?.value === "number" ? [["Fly", stat(result,"movement.fly")]] : [])]),
                element("h4",{text:"Armor Class"}), facts(ac.map(([label,key]) => [label,stat(result,key)])),
                element("h4",{text:"Ability scores"}), facts(abilities.map(a=>[title(a),stat(result,"ability."+a+".score")])),
                element("h4",{text:"Saving throws"}), facts(saves.map(a=>[title(a),signed(stat(result,"save."+a))])),
                element("h4",{text:"Natural attacks"}), element("ul",{},attacks),
                ...(powers.length ? [element("h4",{text:"Breath abilities"}), element("ul",{},powers)] : []));
        } catch {
            if (id === requestId) output.textContent = "Could not load this statblock. Submit the level again to retry.";
        }
    }
    form.addEventListener("submit", event => { event.preventDefault(); void load(); });
    preset.addEventListener("change", () => {
        const value = available.find(x => x.id === preset.value);
        if (value) { input.value = String(value.totalLevel); void load(); }
    });
    input.addEventListener("input", () => {
        requestId++;
        preset.value = "";
        output.textContent = "Select Preview to apply the edited level.";
    });
    void load();
    return section;
}
