import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createRulesetReader } from "../src/RulesWiki.Web/wwwroot/native-presentation.js";
import { renderNativeDetail } from "../src/RulesWiki.Web/wwwroot/native-rule-detail.js";
const dom = new JSDOM("<main></main>", {url:"https://test.local/rules/monster.dragon-gold"});
for (const k of ["window","document","HTMLElement","Element","Node","Event"]) globalThis[k] = dom.window[k];
const id="monster.dragon-gold", fingerprint="d".repeat(64), rulesetId="first-party-001";
const context={rulesetId,fingerprint};
const descriptor={id:rulesetId,fingerprint,capabilities:{read:true,creatureReferenceContractVersion:1}};
const calls=[];
const reader=createRulesetReader({
    async getNativeCreatureReference(r,f,i,l){
        calls.push([r,f,i,l]);
        return {contractVersion:1,rulesetId:r,fingerprint:f,ruleId:i,presets:[{id:"adult",name:"Adult",totalLevel:10}],
          preview:{creatureLevel:l,definitionId:i,sizeId:"size.small",values:{"ac.normal":{value:13+l},
              "hit-points.maximum":{value:13+l}}, naturalAttackAccuracy:[],levelAbilities:[]}};
    }
},context,descriptor);
const rule={id,kind:"monster",name:"Gold Dragon",definition:{id,kind:"monster",name:"Gold Dragon",
    definition:{progressionId:"creature-progression.dragon-gold"}}};
const mount=document.querySelector("main");
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
await renderNativeDetail(mount,{rulesetId,fingerprint,rule},()=>{},null,{reader});
await tick();
assert.deepEqual(calls.at(-1),[rulesetId,fingerprint,id,1]);
assert.match(mount.textContent,/Standard14/);
assert.doesNotMatch(mount.textContent,/Challenge Rating/);
const select=mount.querySelector("select");
select.value="adult";
select.dispatchEvent(new Event("change"));
await tick();
assert.equal(calls.at(-1)[3],10);
assert.match(mount.textContent,/Standard23/);
const input=mount.querySelector("input");
input.value="7"; input.dispatchEvent(new Event("input"));
mount.querySelector("form").dispatchEvent(new Event("submit",{cancelable:true}));
await tick();
assert.equal(calls.at(-1)[3],7);
assert.equal(select.value,"");
assert.match(mount.textContent,/Standard20/);
input.value="21";
mount.querySelector("form").dispatchEvent(new Event("submit",{cancelable:true}));
assert.equal(calls.at(-1)[3],7);
assert.match(mount.textContent,/whole level from 1 to 20/);
console.log("Creature reference: pinned reader, default view, editable presets, and bounded input passed.");
