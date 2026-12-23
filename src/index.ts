export { createEditorClient, type EditorClient } from "./client";
export { EditorError, type EditorErrorCode, isEditorError } from "./errors";
export type { PrepareContentInput, PreparedContent } from "./media";
export { defaultImageTypes } from "./settings";
export type {
	DeleteDocumentResult,
	EditorClientConfig,
	FirebaseSource,
	ImagePathContext,
	PendingImage,
	SaveDocumentInput,
	SaveDocumentResult,
	SavedMedia,
	StoredImage,
} from "./types";
