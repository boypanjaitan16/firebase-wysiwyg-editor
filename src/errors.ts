export type EditorErrorCode =
	"unsupported-image" | "image-too-large" | "already-exists";

/** An error this package raises itself; Firebase errors pass through as is. */
export class EditorError extends Error {
	readonly code: EditorErrorCode;

	constructor(code: EditorErrorCode, message: string) {
		super(message);
		this.name = "EditorError";
		this.code = code;
	}
}

export function isEditorError(
	value: unknown,
	code?: EditorErrorCode,
): value is EditorError {
	return (
		value instanceof EditorError && (code === undefined || value.code === code)
	);
}
