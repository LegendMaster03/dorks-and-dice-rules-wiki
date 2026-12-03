const colors = Object.freeze({
    Bitter:"#59765b", Salty:"#8599b4", Sour:"#b3a24b", Sweet:"#b37782", Umami:"#ad8050"
});
const svgNode = (name, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
};
function portionIcon(flavor) {
    const color = Object.hasOwn(colors,flavor) ? colors[flavor] : "currentColor";
    const svg = svgNode("svg",{viewBox:"0 0 65 65","aria-hidden":"true",class:"native-class-portion-icon"});
    svg.append(
        svgNode("ellipse",{cx:32.5,cy:54,rx:29,ry:7,fill:"currentColor",opacity:.08}),
        svgNode("path",{d:"M10 24H55L48 48H17Z",fill:color,"fill-opacity":.35,stroke:color,"stroke-width":1.5}),
        svgNode("path",{d:"M9 24C3 14 17 10 22 13C22 1 40 1 41 13C52 9 63 19 55 24Z",fill:color,"fill-opacity":.7,stroke:color,"stroke-width":1.2}),
        svgNode("path",{d:"M23 29L26 43M32 29V43M42 29L39 43",stroke:color,"stroke-width":1.2}));
    return svg;
}
// Match the Core response's published labels, not a class ID or mechanical
// formula. Unknown or changed response shapes fall back to generic cards.
export function decorateBatchPreview(value, groups, controlElements, groupedControls) {
    const source = value.groups ?? [];
    const batchIndex = source.findIndex(g=>g.title==="Hypothetical prepared batch");
    const flavorsIndex = source.findIndex(g=>g.title==="Magical flavors");
    if(batchIndex<0||flavorsIndex<0||!document.createElementNS)return;
    const batch = source[batchIndex], flavors = source[flavorsIndex];
    const names = new Set(flavors.cards.map(card=>card.title));
    if(!names.size||names.size!==flavors.cards.length||!batch.cards.length||
        new Set(batch.cards.map(card=>card.title)).size!==batch.cards.length)return;
    const assignments = batch.cards.map(card=>card.facts.find(f=>f.label==="Flavor")?.value);
    if(assignments.some(flavor=>!names.has(flavor)))return;
    const portionGroup = groupedControls.get("Individual portion flavors");
    const portionControls = value.controls.filter(c=>c.group==="Individual portion flavors");
    const perPortion = new Map(portionControls.map(c=>[c.label,c]));
    if(portionGroup && (perPortion.size!==batch.cards.length ||
        portionControls.length!==batch.cards.length || batch.cards.some(card=>{
            const control=perPortion.get(card.title);
            return !control||control.kind!=="choice"||!controlElements.has(control.key)||
                control.options.find(o=>o.value===control.value)?.label!==card.facts.find(f=>f.label==="Flavor")?.value;
        })))return;
    // The controls are actual existing Core-driven controls, moved rather than
    // cloned. Each request still sends the unchanged numeric input value.
    const grid = groups[batchIndex].querySelector(".native-class-preview-card-grid");
    const cards = [...grid.children];
    if(cards.length!==batch.cards.length)return;
    groups[batchIndex].classList.add("native-class-prepared-batch");
    grid.classList.add("native-class-portion-grid");
    cards.forEach((card,i)=>{
        card.classList.add("native-class-portion");
        card.insertBefore(portionIcon(assignments[i]),card.firstChild);
        const control=perPortion.get(batch.cards[i].title);
        if(control)card.append(controlElements.get(control.key));
    });
    if(portionGroup)portionGroup.disclosure.hidden=true;
    const flavorCards=[...groups[flavorsIndex].querySelector(".native-class-preview-card-grid").children];
    flavors.cards.forEach((card,i)=>{
        flavorCards[i]?.insertBefore(portionIcon(card.title),flavorCards[i].firstChild);
    });
    groups[flavorsIndex].classList.add("native-class-flavor-effects");
}
