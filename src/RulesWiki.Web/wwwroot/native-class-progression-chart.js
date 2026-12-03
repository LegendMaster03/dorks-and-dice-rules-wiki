// Presentation-only chart. Points are explicit authored or evaluated values;
// axes and interpolation are visual geometry, never game mechanics.
const colors = ["var(--bs-primary, #5b5487)", "var(--bs-info, #337a88)", "var(--bs-success, #48804c)", "var(--bs-warning, #9b6c29)"];
const el = (tag, text, attrs = {}) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,String(v));
    return node;
};
export function renderProgressionChart(title, series, xLabel = "Class level") {
    if (typeof document.createElementNS !== "function") return null;
    const usable = series.filter(s => s.points.length > 0 && s.points.every(p =>
        Number.isFinite(p.x) && Number.isFinite(p.y) && p.y >= 0));
    if (!usable.length) return null;
    const points = usable.flatMap(s => s.points);
    const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
    const maxY = Math.max(1, ...points.map(p => p.y));
    const left=44, right=580, top=18, bottom=164;
    const x = v => left + (v-minX)/Math.max(1,maxX-minX)*(right-left);
    const y = v => bottom-v/maxY*(bottom-top);
    const svgEl = (tag, attrs = {}, text) => {
        const n = document.createElementNS("http://www.w3.org/2000/svg",tag);
        for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,String(v));
        if(text!==undefined)n.textContent=text;
        return n;
    };
    const section = el("section", undefined, {class:"native-class-progression-chart","data-chart-title":title});
    section.append(el("h4",title));
    const svg=svgEl("svg",{viewBox:"0 0 604 200",role:"img","aria-label":title+"; exact values in the table"});
    const ticks = [...new Set(Array.from({length:5},(_,i)=>Math.round(maxY*i/4)))];
    for(const tick of ticks){
        svg.append(svgEl("line",{x1:left,y1:y(tick),x2:right,y2:y(tick),class:"native-class-chart-grid"}));
        svg.append(svgEl("text",{x:left-8,y:y(tick)+4,"text-anchor":"end",class:"native-class-chart-axis"},tick));
    }
    const levels=[...new Set(points.map(p=>p.x))].sort((a,b)=>a-b);
    const labels=levels.filter((_,i)=>i===0||i===levels.length-1||i%Math.ceil(levels.length/7)===0);
    for(const level of labels)svg.append(svgEl("text",{x:x(level),y:181,"text-anchor":"middle",class:"native-class-chart-axis"},level));
    svg.append(svgEl("text",{x:(left+right)/2,y:198,"text-anchor":"middle",class:"native-class-chart-axis"},xLabel));
    const legend=el("div",undefined,{class:"native-class-chart-legend"});
    usable.forEach((s,i)=>{
        const color=colors[i%colors.length];
        const sorted=[...s.points].sort((a,b)=>a.x-b.x);
        // Discrete level values are joined using a step line, not interpolated.
        let path="M "+x(sorted[0].x)+" "+y(sorted[0].y);
        for(const p of sorted.slice(1))path+=" H "+x(p.x)+" V "+y(p.y);
        svg.append(svgEl("path",{d:path,fill:"none",stroke:color,"stroke-width":2.5,"stroke-linejoin":"round"}));
        for(const p of sorted){
            const circle=svgEl("circle",{cx:x(p.x),cy:y(p.y),r:3,fill:color,"data-level":p.x,"data-value":p.y,"data-series":s.name});
            circle.append(svgEl("title",{},s.name+" · "+xLabel+" "+p.x+": "+p.y));svg.append(circle);
        }
        const label=el("span",undefined);const swatch=el("i",undefined,{"aria-hidden":"true"});swatch.style.background=color;
        label.append(swatch,document.createTextNode(s.name));legend.append(label);
    });
    section.append(svg,legend);
    return section;
}
