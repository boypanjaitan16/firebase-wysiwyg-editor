import {
	type DocumentData,
	type DocumentReference,
	doc,
} from "firebase/firestore";
import * as media from "./media";
import * as save from "./save";
import { resolveSettings } from "./settings";
import type {
	DeleteDocumentResult,
	EditorClientConfig,
	SaveDocumentInput,
	SaveDocumentResult,
	StoredImage,
} from "./types";

export type EditorClient = {
	readonly collection: string;
	/** Accepted image MIME types, for a file input's `accept`. */
	readonly accept: readonly string[];
	readonly maxBytes: number;
	/** Reference to a document in the configured collection. */
	docRef(id: string): DocumentReference<DocumentData>;
	/** Throws an `EditorError` for an unsupported or oversized image. */
	validateImage(file: File): void;
	/** Uploads one image to the slot's Storage path. */
	uploadImage(docId: string, slot: string, file: File): Promise<StoredImage>;
	deleteImage(image: StoredImage): Promise<void>;
	prepareContent(
		input: media.PrepareContentInput,
	): Promise<media.PreparedContent>;
	/**
	 * Uploads pending images and attachments, writes the document, and deletes
	 * images it no longer uses. If an upload or the write fails, the images
	 * uploaded by this call are deleted and the stored ones are left alone.
	 */
	saveDocument<T = DocumentData>(
		input: SaveDocumentInput,
	): Promise<SaveDocumentResult<T>>;
	/** Deletes the document, then every image it references. */
	deleteDocument(
		id: string,
		stored: DocumentData | null,
	): Promise<DeleteDocumentResult>;
};

export function createEditorClient(config: EditorClientConfig): EditorClient {
	const settings = resolveSettings(config);
	return {
		collection: settings.collection,
		accept: settings.accept,
		maxBytes: settings.maxBytes,
		docRef: (id) => doc(settings.firestore(), settings.collection, id),
		validateImage: (file) => media.validateImage(settings, file),
		uploadImage: (docId, slot, file) =>
			media.uploadImage(settings, docId, slot, file),
		deleteImage: (image) => media.deleteImage(settings, image),
		prepareContent: (input) => media.prepareContent(settings, input),
		saveDocument: <T>(input: SaveDocumentInput) =>
			save.saveDocument<T>(settings, input),
		deleteDocument: (id, stored) => save.deleteDocument(settings, id, stored),
	};
}
