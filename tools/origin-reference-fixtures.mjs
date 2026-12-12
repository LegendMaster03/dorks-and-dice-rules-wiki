import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base=new URL("./fixtures/origin-reference/",import.meta.url);
export const manifest=JSON.parse(readFileSync(new URL("final-contract-manifest.json",base),"utf8"));
export const captures=JSON.parse(readFileSync(new URL("contract-f146f9d.json",base),"utf8"));
assert.equal(manifest.coreCommit,"f146f9df543c4f318fff8d722afb6bc69394cb78");
assert.equal(Object.keys(captures).length,manifest.fixtureCount);
for(const envelope of Object.values(captures)){
    assert.equal(envelope.rulesetId,manifest.rulesetId);
    assert.equal(envelope.fingerprint,manifest.fingerprint);
    assert.equal(envelope.contractVersion,manifest.contractVersion);
}
