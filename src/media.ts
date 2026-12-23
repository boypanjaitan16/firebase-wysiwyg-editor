import {
	deleteObject,
	getDownloadURL,
	ref,
	uploadBytes,
} from "firebase/storage";
import { EditorError } from "./errors";
import { extensionFor, type Settings } from "./settings";
import type { PendingImage, StoredImage } from "./types";

function formatBytes(bytes: number): string {
	const megabytes = bytes / (1024 * 1024);
	if (megabytes >= 1) return `${Number(megabytes.toFixed(1))} MB`;
	return `${Math.round(bytes / 1024)} KB`;
}

export function validateImage(settings: Settings, file: File): void {
	if (!settings.accept.includes(file.type))
		throw new EditorError("unsupported-image", "Unsupported image format.");
	if (file.size > settings.maxBytes)
		throw new EditorError(
			"image-too-large",
			`Images must be ${formatBytes(settings.maxBytes)} or smaller.`,
		);
}

export async function uploadImage(
	settings: Settings,
	docId: string,
	slot: string,
	file: File,
): Promise<StoredImage> {
	validateImage(settings, file);
	const path = settings.path({
		collection: settings.collection,
		docId,
		slot,
		file,
		extension: extensionFor(file.type),
	});
	const storageRef = ref(settings.storage(), path);
	await uploadBytes(storageRef, file, { contentType: file.type });
	try {
		return { path, url: await getDownloadURL(storageRef) };
	} catch (error) {
		await deleteObject(storageRef).catch(() => undefined);
		throw error;
	}
}

export async function deleteImage(
	settings: Settings,
	image: StoredImage,
): Promise<void> {
	await deleteObject(ref(settings.storage(), image.path));
}

/** Deletes every image; reports whether any deletion failed. */
export async function deleteImages(
	settings: Settings,
	images: readonly StoredImage[],
): Promise<boolean> {
	const results = await Promise.allSettled(
		images.map((image) => deleteImage(settings, image)),
	);
	return results.some((result) => result.status === "rejected");
}

export type PrepareContentInput = {
	docId: string;
	html: string;
	pendingImages?: readonly PendingImage[];
	/** Images the stored document used before this save. */
	previousImages?: readonly StoredImage[];
};

export type PreparedContent = {
	/** The HTML with pending images pointing at their Storage URLs. */
	html: string;
	/** Every image the content uses, once each. */
	images: StoredImage[];
	/** Images uploaded by this call; delete them if the save fails. */
	newImages: StoredImage[];
	/** Previous images the content no longer uses. */
	obsoleteImages: StoredImage[];
};

/**
 * Uploads the pending images the HTML still uses and points them at Storage.
 * Images already stored are kept; any other `<img>` is removed, so the content
 * only references images this package manages. If an upload fails, the images
 * uploaded before it are deleted and the error is rethrown.
 */
export async function prepareContent(
	settings: Settings,
	input: PrepareContentInput,
): Promise<PreparedContent> {
	const document = new DOMParser().parseFromString(input.html, "text/html");
	const pending = new Map(
		(input.pendingImages ?? []).map((image) => [image.url, image.file]),
	);
	const previous = input.previousImages ?? [];
	const existing = new Map(previous.map((image) => [image.url, image]));
	const uploaded = new Map<string, StoredImage>();
	const newImages: StoredImage[] = [];
	const used = new Map<string, StoredImage>();

	try {
		for (const element of document.querySelectorAll("img")) {
			const src = element.getAttribute("src") ?? "";
			const stored = existing.get(src);
			if (stored) {
				used.set(stored.path, stored);
				continue;
			}
			const file = pending.get(src);
			if (!file) {
				element.remove();
				continue;
			}
			let image = uploaded.get(src);
			if (!image) {
				image = await uploadImage(settings, input.docId, "body", file);
				uploaded.set(src, image);
				newImages.push(image);
			}
			used.set(image.path, image);
			element.setAttribute("src", image.url);
		}
	} catch (error) {
		await deleteImages(settings, newImages);
		throw error;
	}

	return {
		html: document.body.innerHTML,
		images: [...used.values()],
		newImages,
		obsoleteImages: previous.filter((image) => !used.has(image.path)),
	};
}
