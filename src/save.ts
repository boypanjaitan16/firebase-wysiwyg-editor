import {
	type DocumentData,
	deleteDoc,
	doc,
	runTransaction,
	updateDoc,
} from "firebase/firestore";
import { EditorError } from "./errors";
import { deleteImages, prepareContent, uploadImage } from "./media";
import type { Settings } from "./settings";
import type {
	DeleteDocumentResult,
	SaveDocumentInput,
	SaveDocumentResult,
	StoredImage,
} from "./types";

function isStoredImage(value: unknown): value is StoredImage {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as StoredImage).path === "string" &&
		typeof (value as StoredImage).url === "string"
	);
}

/** Every image a stored document references: content images and attachments. */
export function documentImages(
	settings: Settings,
	data: DocumentData | null,
): { images: StoredImage[]; attachments: Record<string, StoredImage | null> } {
	const images = data?.[settings.imagesField];
	const attachments: Record<string, StoredImage | null> = {};
	for (const [name, field] of Object.entries(settings.attachmentFields)) {
		const value = data?.[field];
		attachments[name] = isStoredImage(value) ? value : null;
	}
	return {
		images: Array.isArray(images) ? images.filter(isStoredImage) : [],
		attachments,
	};
}

export async function saveDocument<T = DocumentData>(
	settings: Settings,
	input: SaveDocumentInput,
): Promise<SaveDocumentResult<T>> {
	const previous = documentImages(settings, input.previous);
	const content = await prepareContent(settings, {
		docId: input.id,
		html: input.content,
		pendingImages: input.pendingImages,
		previousImages: previous.images,
	});
	const newImages = [...content.newImages];
	const attachments: Record<string, StoredImage | null> = {};

	try {
		for (const name of Object.keys(settings.attachmentFields)) {
			const next = input.attachments?.[name];
			if (next === undefined) {
				attachments[name] = previous.attachments[name] ?? null;
			} else if (next instanceof File) {
				const image = await uploadImage(settings, input.id, name, next);
				newImages.push(image);
				attachments[name] = image;
			} else {
				attachments[name] = next;
			}
		}
	} catch (error) {
		await deleteImages(settings, newImages);
		throw error;
	}

	const data: DocumentData = {
		...input.build({
			content: content.html,
			images: content.images,
			attachments,
		}),
		[settings.contentField]: content.html,
		[settings.imagesField]: content.images,
	};
	for (const [name, field] of Object.entries(settings.attachmentFields))
		data[field] = attachments[name];

	try {
		const db = settings.firestore();
		const reference = doc(db, settings.collection, input.id);
		if (input.mode === "update") {
			await updateDoc(reference, data);
		} else {
			await runTransaction(db, async (transaction) => {
				const existing = await transaction.get(reference);
				if (existing.exists())
					throw new EditorError(
						"already-exists",
						"A document with this ID already exists.",
					);
				transaction.set(reference, data);
			});
		}
	} catch (error) {
		await deleteImages(settings, newImages);
		throw error;
	}

	const retained = new Set(content.images.map((image) => image.path));
	for (const image of Object.values(attachments))
		if (image) retained.add(image.path);
	const obsolete = [
		...previous.images,
		...Object.values(previous.attachments).filter(isStoredImage),
	].filter((image) => !retained.has(image.path));

	return {
		data: data as T,
		cleanupFailed: await deleteImages(settings, obsolete),
	};
}

export async function deleteDocument(
	settings: Settings,
	id: string,
	stored: DocumentData | null,
): Promise<DeleteDocumentResult> {
	await deleteDoc(doc(settings.firestore(), settings.collection, id));
	const { images, attachments } = documentImages(settings, stored);
	const all = [...images, ...Object.values(attachments).filter(isStoredImage)];
	const unique = [...new Map(all.map((image) => [image.path, image])).values()];
	return { cleanupFailed: await deleteImages(settings, unique) };
}
