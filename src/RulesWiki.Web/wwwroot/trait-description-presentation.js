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
