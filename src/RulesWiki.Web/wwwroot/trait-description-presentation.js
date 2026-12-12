// Presentation only: use Core's resolved text, never interpolate or alter the payload.
export function traitDescription(presentation, authored = null) {
    if (presentation != null) {
        if (presentation.validTemplate === true && presentation.isResolved === true &&
            Array.isArray(presentation.unresolvedPaths) && presentation.unresolvedPaths.length === 0 &&
            typeof presentation.text === "string" && !/[{}]/.test(presentation.text))
            return presentation.text;
        return "Description configuration unresolved.";
    }
    // Literal authored prose needs no configuration. A template without a
    // presentation sidecar remains explicitly unresolved.
    return typeof authored === "string" && authored.trim()
        ? (/[{}]/.test(authored) ? "Description configuration unresolved." : authored) : null;
}

// Keep the raw source object intact. Mechanical evidence disclosures omit the
// two prose fields already presented through Core's descriptive sidecars.
export function traitMechanicalEvidence(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    const {description,alternateStrikeMode,...evidence}=value;
    if (alternateStrikeMode !== undefined) {
        if (alternateStrikeMode !== null && typeof alternateStrikeMode === "object" && !Array.isArray(alternateStrikeMode)) {
            const {description:alternateDescription,...alternateEvidence}=alternateStrikeMode;
            evidence.alternateStrikeMode=alternateEvidence;
        } else evidence.alternateStrikeMode=alternateStrikeMode;
    }
    return evidence;
}
