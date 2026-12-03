import { normalizeClassOption } from "./native-class-option-detail.js";
import { classSystemRoutes } from "./native-class-customization.js";
const nativeId = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const parentTypes = [
    ["parentSpecialization", "artistic-specialization"],
    ["parentExpression", "artistic-expression"],
    ["parentClass", "class"]
];
// Resolve class and intermediate owners from the current snapshot. Never guess
// a parent from a rule-name prefix. The existing full-rule router owns all links.
export function wrapClassOptionNavigation(page, rule, { node, reader, hrefForRule, fingerprint }) {
    if (!reader) return page;
    const nav = node("nav", { className: "native-class-navigation native-class-option-navigation",
        attributes: { "aria-label": "Class reference sections" } });
    nav.hidden = true;
    const crumbs = node("nav", { className: "native-class-breadcrumbs", attributes: { "aria-label": "Rule ancestry" } });
    crumbs.hidden = true;
    const content = node("div", { className: "native-class-subwiki-page" }, crumbs, page);
    const root = node("div", { className: "native-class-reference native-class-option-workspace" },
        node("div", { className: "native-class-subwiki-layout", attributes: { "data-option-navigation": "pending" } }, nav, content));
    Promise.resolve().then(async () => {
        const chain = [normalizeClassOption(rule)];
        const visited = new Set([rule.id]);
        while (chain[0].kind !== "class") {
            const current = chain[0];
            const parent = parentTypes.find(([field]) => typeof current.definition[field] === "string");
            if (!parent) return;
            const [field, expectedKind] = parent, id = current.definition[field];
            if (!nativeId.test(id) || visited.has(id) || chain.length >= 5) throw new Error("Invalid ownership chain.");
            const envelope = await reader.resolve(id);
            if (envelope.rule?.id !== id || envelope.rule.kind !== expectedKind ||
                (fingerprint && envelope.fingerprint !== fingerprint)) throw new Error("Parent reference mismatch.");
            visited.add(id);
            chain.unshift(normalizeClassOption(envelope.rule));
        }
        if (!root.isConnected) return;
        const [owner, ...children] = chain;
        const href = fragment => hrefForRule(owner.id) + "#" + fragment;
        nav.append(node("strong", { className: "wiki-class-nav-name", text: owner.name }));
        for (const [title, fragment] of [["Overview", "native-class-overview"],
            ["Advancement", "native-class-progression"], ["Class Features", "native-class-features"]])
            nav.append(node("a", { text: title, attributes: { href: href(fragment) } }));
        const activeCategory = children[0]?.kind;
        for (const system of classSystemRoutes(owner.definition)) {
            nav.append(node("a", { text: system.label, attributes: { href: href(system.fragment) } }));
            if (system.category === activeCategory) for (const [index, child] of children.entries())
                nav.append(node("a", { text: child.name, className: "native-class-option-nav-child",
                    attributes: { href: hrefForRule(child.id), "data-depth": index + 1,
                        ...(child.id === rule.id ? { "aria-current": "page" } : {}) } }));
        }
        const list = node("ol");
        for (const entry of chain) list.append(node("li", {}, entry.id === rule.id
            ? node("span", { text: entry.name, attributes: { "aria-current": "page" } })
            : node("a", { text: entry.name, attributes: { href: hrefForRule(entry.id) } })));
        crumbs.append(list);
        // Parent fact links are also canonicalized, not left as formatted IDs.
        for (const link of page.querySelectorAll(".native-class-option-facts a")) {
            const parent = chain.slice(0,-1).find(entry => link.getAttribute("href") === hrefForRule(entry.id));
            if (parent) link.textContent = parent.name;
        }
        nav.hidden = false;
        crumbs.hidden = false;
        root.querySelector("[data-option-navigation]").setAttribute("data-option-navigation", "ready");
    }).catch(() => {
        if (!root.isConnected) return;
        crumbs.hidden = false;
        crumbs.append(node("p", { text: "Parent reference unavailable in the current catalog." }));
    });
    return root;
}
