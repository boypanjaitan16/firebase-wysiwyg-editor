import type { DocumentData, Firestore } from "firebase/firestore";
import type { FirebaseStorage } from "firebase/storage";

/** An image stored in Firebase Storage, as saved on the document. */
export type StoredImage = { path: string; url: string };

/**
 * An image added in the editor but not uploaded yet. `url` is the `blob:` URL
 * the editor shows until the document is saved.
 */
export type PendingImage = { url: string; file: File };

/** A Firebase service instance, or a getter that returns it when first used. */
export type FirebaseSource<T> = T | (() => T);

export type ImagePathContext = {
	collection: string;
	docId: string;
	/** `"body"` for images in the content, or the attachment name. */
	slot: string;
	file: File;
	/** File extension for the image type, without the dot. */
	extension: string;
};

export type EditorClientConfig = {
	firestore: FirebaseSource<Firestore>;
	storage: FirebaseSource<FirebaseStorage>;
	/** Collection that holds the edited documents. */
	collection: string;
	fields?: {
		/** Field that holds the HTML. Default `"content"`. */
		content?: string;
		/** Field that holds the images used in the content. Default `"images"`. */
		images?: string;
		/**
		 * Single-image fields saved with the document, such as a cover, keyed by
		 * attachment name. Each value is the field name on the document.
		 */
		attachments?: Record<string, string>;
	};
	images?: {
		/** Accepted MIME types. Default JPEG, PNG, WebP, and GIF. */
		accept?: readonly string[];
		/** Largest accepted file, in bytes. Default 5 MB. */
		maxBytes?: number;
		/**
		 * Storage path for a new image. Default
		 * `<collection>/<docId>/<slot>/<random UUID>.<extension>`.
		 */
		path?: (context: ImagePathContext) => string;
	};
};

/** What `saveDocument` uploaded and kept, handed to `build`. */
export type SavedMedia = {
	/** The HTML with every pending image replaced by its Storage URL. */
	content: string;
	images: StoredImage[];
	attachments: Record<string, StoredImage | null>;
};

export type SaveDocumentInput = {
	id: string;
	/** `create` fails with `already-exists` when the document exists. */
	mode: "create" | "update";
	/** The editor HTML; it may still contain `blob:` URLs of pending images. */
	content: string;
	pendingImages?: readonly PendingImage[];
	/** The stored document before this save, or `null` for a new one. */
	previous: DocumentData | null;
	/**
	 * Attachments to change. A `File` is uploaded, a `StoredImage` is kept, and
	 * `null` removes the attachment. Leave a name out to keep the stored one.
	 */
	attachments?: Record<string, File | StoredImage | null>;
	/**
	 * Returns the rest of the document. The content, images, and attachment
	 * fields are set on top of it.
	 */
	build: (media: SavedMedia) => DocumentData;
};

export type SaveDocumentResult<T = DocumentData> = {
	/** The document as written. */
	data: T;
	/** True when an image the document no longer uses could not be deleted. */
	cleanupFailed: boolean;
};

export type DeleteDocumentResult = { cleanupFailed: boolean };
