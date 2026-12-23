import type { Firestore } from "firebase/firestore";
import type { FirebaseStorage } from "firebase/storage";
import type {
	EditorClientConfig,
	FirebaseSource,
	ImagePathContext,
} from "./types";

export const defaultImageTypes = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
] as const;

const extensions: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/avif": "avif",
	"image/svg+xml": "svg",
};

/** The config with every default filled in. */
export type Settings = {
	firestore: () => Firestore;
	storage: () => FirebaseStorage;
	collection: string;
	contentField: string;
	imagesField: string;
	attachmentFields: Record<string, string>;
	accept: readonly string[];
	maxBytes: number;
	path: (context: ImagePathContext) => string;
};

function lazy<T>(source: FirebaseSource<T>): () => T {
	return typeof source === "function" ? (source as () => T) : () => source;
}

export function extensionFor(type: string): string {
	return extensions[type] ?? type.split("/")[1]?.split("+")[0] ?? "bin";
}

export function resolveSettings(config: EditorClientConfig): Settings {
	return {
		firestore: lazy(config.firestore),
		storage: lazy(config.storage),
		collection: config.collection,
		contentField: config.fields?.content ?? "content",
		imagesField: config.fields?.images ?? "images",
		attachmentFields: config.fields?.attachments ?? {},
		accept: config.images?.accept ?? defaultImageTypes,
		maxBytes: config.images?.maxBytes ?? 5 * 1024 * 1024,
		path:
			config.images?.path ??
			(({ collection, docId, slot, extension }) =>
				`${collection}/${docId}/${slot}/${crypto.randomUUID()}.${extension}`),
	};
}
