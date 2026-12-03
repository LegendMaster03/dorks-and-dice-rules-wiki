# Shared class wiki V12 — implementation increment 1 (2026-12-03)

## Scope and audited revisions

- Wiki: `475b8353b27930ece4e07890a21a8e8f966f4d1e`
- Core: `4ea4f23cfe0b308e680e2265b214f6edfa8f43cb`
- Site: `aa15e85c5edf032275320b20442fe6c09501be5f`

The approved V12 HTML is a presentation reference, not a content source. Keep the existing native reference reader, registry, hosted operations, imported class adapter, and generic reference fallback. No new browser-to-Core connection or character state is required.

## Increment

The native class adapter recognizes the authored `artisticExpressionRuleId` relationship. The linked rule's explicit Expression IDs are reconciled with the authorized catalog and exact reverse class ownership. Only present, referenced records appear as available; mismatches are reported. Expressions and Techniques remain independent rule identities. Nested catalogs use exact `parentExpression` ownership for Techniques and exact `parentClass` plus `requiredPact` for Pact-specific Invocations. Discovery uses the existing snapshot-pinned native rules page and detail operations, with bounded concurrent record reads. The linked and standalone option views use the same renderer. No display name determines membership or mechanical eligibility.

The compact directory primitive now supports multi-entry search and bottom-aligned links; it is reused by Patron and Expression directories. Existing Pact disclosures remain pending full V12 directory conversion. The shared sub-wiki layout exposes separate Overview, Advancement, Class Features, and authored customization panels through stable local fragments; mounted panels preserve disclosure and filter state. Invocation filtering gains generic/Pact-specific modes and explicit repeatability where supplied. Minimum Bard levels, associated training, Casting Method grants, prerequisites and authored action presentations are visible from native records. Unknown fields remain readable through the existing structured fallback.

## Remaining dependencies and acceptance limits

- Full V12 visual polish, class identity and iconography, complete detail breadcrumbs, shared Pact directory layout, progression views/charts, specialized mechanical demonstrations, and visual/accessibility review are outstanding.
- The Core private reference endpoints currently expose authorized catalog summaries and full native records, not a dedicated class-exploration contract. Bard mechanics classes contain authoritative calculations for Inspiration, training, culinary, painting and singing. The character acquisition endpoint requires verified character authority; do not reuse it for hypothetical Wiki exploration.
- Add a bounded, authenticated, fingerprint-pinned read-only reference projection/preview contract in Core for the relevant mechanical results, and consume it through the existing private client/operation dispatcher. Reuse Core evaluators; no Wiki formulas or extracted prototype values. Express unresolved values explicitly. Full Bard mechanical rule prose also needs reconciliation with current Core authored records: the current Expression and Technique descriptions often provide summaries and unresolved action presentations rather than the complete detailed V12 text.
- Invocation setting/Tasimin filtering requires verified authored restriction metadata. Do not infer setting availability from display names. No setting-specific entries or metadata were established by the inspected sample records.
- The first-party catalog does not expose parent ownership in search summaries; discovery currently reads each candidate record. A scoped relationship projection is a potential optimization for large catalogs. Measure before changing the general catalog.
- The new DOM test uses isolated simulated Core responses through the production reference API adapter and reader. This is not actual Core host publication/cache-invalidation acceptance, browser visual acceptance, or a release approval. No production content or main branch changes.

## V13 design update (Core revision pending)

V13 supersedes the V12 visual baseline. It distinguishes base class features, Expression-owned foundational and level-granted features, nested Artistic Specializations with their own level-based progression, and elective Artistic Techniques. The Expression's ordinary scheduled features must render independently of its elective Technique catalog, even if Core reclassifies an existing Technique into such a feature. No minimum eligibility level alone is a grant.

The shared option reader now presents explicit inline level-feature records and the established class `progression[].featureGrants` shape in a feature schedule. It works without hard-coded level bands or particular Expression identities. Separate reference IDs link to the published record, and repeat grants remain visible at their distinct levels. The interface fixture demonstrates adding and changing Expression-owned scheduled traits independently of elective Techniques. The Bard overview acknowledges Specializations as a separate progression path; no fixture specialization is presented as an available rule.

The V13 Cooking examples (Slow Cooking, Fast Food, Patissier) are historical design examples, and the Painting examples (Quadratura, Cubism, Futurism) are proposed reclassifications with unresolved allocation. Do not publish or remove any of these based on the mockup. The final specialization catalog kind, parent relationships, acquisition rules, feature-grant shape, and redirects for replaced rule identities must be reconciled with the revised Core snapshot after the owner signals it is clear. Reuse shared directory and option feature components rather than introduce a Bard-specific renderer. The UI must not assume every Expression has Specializations or that all options use one standard level schedule. No Core or Site changes during the class revision work.

## Merged Core reconciliation

Core main inspected at `a7c8b763ff169854a4ef2e5ab17a6e91bd19e177`. The native rule defines Technique opportunities at 10, 14, 18; Specialization progression at 3 and 6 where enabled. The UI reads those arrays. Painting has three referenced selectable playtest Specializations, each currently publishing only a level-3 description in `progression[].bardLevel`; no level-6 effects are fabricated. Cooking has three referenced but explicitly nonselectable Specializations (including the actual authored name Patisserie); Singing has an empty referenced list. The shared option renderer now accepts the published descriptive progression shape, preserves linked and inline ordinary features, and keeps pending records browsable but distinctly not selectable. Membership requires both the published specializationIds and reverse parentExpression. No old Technique alias is fabricated, and no Core change is made by this increment.

The previous V13 CI failure was a presentation test selector collision: the new feature progression table shared the spell-grant CSS selector, causing the Warlock Patron spell-grant count to include feature rows. The dedicated feature table selector preserves the existing spell-grant assertion.

## Shared advancement views

For native classes publishing spell-slot profiles or spell-access fields, the shared table now has Class & features, Spellcasting/Pact Magic, and Full table views. Published spell-level slot contributions are columns of the same table; no spell totals or resource formulas are recalculated. The default class view preserves class-resource columns such as Invocations while the magic view isolates spell access. Other class shapes retain the previous expandable column presentation. This is a deliberate presentation change from the earlier combined default to follow V13; imported structural adapters are unchanged. Artistic-specific reference projections and charts still require additional authoritative data integration.

## Linked feature and artistic progression contract

The current Core specialization progression evaluator supports independently authored `progression[].featureIds` with `artistic-specialization-feature` kind, parentSpecialization and minimumBardLevel. The shared option reader now resolves those records and validates the occurrence owner and level; a feature record has its own reference page and is not treated as a Technique. Standard linked featureGrants retain exact identity, use the returned name and display the returned feature definition. Failed reads show an unavailable reference rather than synthesizing a title or mechanics. The Artistic progression view reads the selection system's authored schedule arrays; it does not assume any milestone levels. Fixture coverage changes both a linked feature's name/description and the grant occurrence between snapshots. Additional numeric resource progression remains dependent on a Core-owned preview/reference projection; no mechanics are computed here.
