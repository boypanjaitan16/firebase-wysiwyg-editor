import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEditorClient } from "./client";
import { isEditorError } from "./errors";
import type { StoredImage } from "./types";

const mocks = vi.hoisted(() => ({
	uploadBytes: vi.fn(),
	getDownloadURL: vi.fn(),
	deleteObject: vi.fn(),
	updateDoc: vi.fn(),
	deleteDoc: vi.fn(),
	runTransaction: vi.fn(),
	transactionGet: vi.fn(),
	transactionSet: vi.fn(),
}));
vi.mock("firebase/storage", () => ({
	uploadBytes: mocks.uploadBytes,
	getDownloadURL: mocks.getDownloadURL,
	deleteObject: mocks.deleteObject,
	ref: vi.fn((_storage: unknown, path: string) => ({ fullPath: path })),
}));
vi.mock("firebase/firestore", () => ({
	doc: vi.fn((_db: unknown, collection: string, id: string) => ({
		path: `${collection}/${id}`,
	})),
	deleteDoc: mocks.deleteDoc,
	updateDoc: mocks.updateDoc,
	runTransaction: mocks.runTransaction,
}));

const client = createEditorClient({
	firestore: () => ({}) as never,
	storage: () => ({}) as never,
	collection: "articles",
	fields: {
		content: "contentHtml",
		images: "bodyImages",
		attachments: { cover: "cover" },
	},
});
const png = () => new File(["x"], "image.png", { type: "image/png" });
const deletedPaths = () =>
	mocks.deleteObject.mock.calls.map(([reference]) => reference.fullPath);

const oldBody: StoredImage = {
	path: "articles/a/body/old.png",
	url: "https://old",
};
const oldCover: StoredImage = {
	path: "articles/a/cover/old.png",
	url: "https://old-cover",
};
const stored = {
	id: "a",
	title: "Old",
	contentHtml: '<p><img src="https://old"></p>',
	bodyImages: [oldBody],
	cover: oldCover,
};

beforeEach(() => {
	vi.clearAllMocks();
	mocks.uploadBytes.mockResolvedValue(undefined);
	mocks.deleteObject.mockResolvedValue(undefined);
	mocks.getDownloadURL.mockImplementation(
		async (reference) => `https://example.test/${reference.fullPath}`,
	);
	mocks.updateDoc.mockResolvedValue(undefined);
	mocks.deleteDoc.mockResolvedValue(undefined);
	mocks.transactionGet.mockResolvedValue({ exists: () => false });
	mocks.runTransaction.mockImplementation(async (_db, callback) =>
		callback({ get: mocks.transactionGet, set: mocks.transactionSet }),
	);
});

describe("saveDocument", () => {
	it("creates the document with the built fields and the media fields", async () => {
		const build = vi.fn(() => ({ id: "a", title: "New" }));
		const result = await client.saveDocument({
			id: "a",
			mode: "create",
			content: '<p><img src="blob:one"></p>',
			pendingImages: [{ url: "blob:one", file: png() }],
			previous: null,
			attachments: { cover: png() },
			build,
		});
		expect(mocks.transactionSet).toHaveBeenCalledOnce();
		const [, written] = mocks.transactionSet.mock.calls[0];
		expect(written).toEqual(result.data);
		expect(written.title).toBe("New");
		expect(written.bodyImages).toHaveLength(1);
		expect(written.contentHtml).toContain(written.bodyImages[0].url);
		expect(written.cover.path).toMatch(/^articles\/a\/cover\//);
		expect(build).toHaveBeenCalledWith({
			content: written.contentHtml,
			images: written.bodyImages,
			attachments: { cover: written.cover },
		});
		expect(result.cleanupFailed).toBe(false);
	});

	it("refuses to create over an existing document and deletes the uploads", async () => {
		mocks.transactionGet.mockResolvedValue({ exists: () => true });
		const error = await client
			.saveDocument({
				id: "a",
				mode: "create",
				content: '<p><img src="blob:one"></p>',
				pendingImages: [{ url: "blob:one", file: png() }],
				previous: null,
				build: () => ({}),
			})
			.catch((reason: unknown) => reason);
		expect(isEditorError(error, "already-exists")).toBe(true);
		expect(mocks.deleteObject).toHaveBeenCalledOnce();
	});

	it("keeps the stored cover when the attachment is left out", async () => {
		await client.saveDocument({
			id: "a",
			mode: "update",
			content: stored.contentHtml,
			previous: stored,
			build: () => ({}),
		});
		const [, written] = mocks.updateDoc.mock.calls[0];
		expect(written.cover).toEqual(oldCover);
		expect(written.bodyImages).toEqual([oldBody]);
		expect(mocks.deleteObject).not.toHaveBeenCalled();
	});

	it("deletes images the saved document no longer uses", async () => {
		const result = await client.saveDocument({
			id: "a",
			mode: "update",
			content: "<p>No images</p>",
			previous: stored,
			attachments: { cover: null },
			build: () => ({}),
		});
		expect(mocks.updateDoc.mock.calls[0][1].cover).toBeNull();
		expect(deletedPaths().sort()).toEqual([oldBody.path, oldCover.path].sort());
		expect(result.cleanupFailed).toBe(false);
	});

	it("keeps stored media when the update fails", async () => {
		mocks.updateDoc.mockRejectedValue(new Error("offline"));
		await expect(
			client.saveDocument({
				id: "a",
				mode: "update",
				content: "<p>No images</p>",
				previous: stored,
				attachments: { cover: png() },
				build: () => ({}),
			}),
		).rejects.toThrow("offline");
		expect(deletedPaths()).toHaveLength(1);
		expect(deletedPaths()[0]).toMatch(/^articles\/a\/cover\//);
	});

	it("deletes body uploads when the attachment upload fails", async () => {
		mocks.uploadBytes
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error("upload failed"));
		await expect(
			client.saveDocument({
				id: "a",
				mode: "create",
				content: '<p><img src="blob:one"></p>',
				pendingImages: [{ url: "blob:one", file: png() }],
				previous: null,
				attachments: { cover: png() },
				build: () => ({}),
			}),
		).rejects.toThrow("upload failed");
		expect(deletedPaths()).toHaveLength(1);
		expect(deletedPaths()[0]).toMatch(/^articles\/a\/body\//);
		expect(mocks.runTransaction).not.toHaveBeenCalled();
	});

	it("reports a failed cleanup without failing the save", async () => {
		mocks.deleteObject.mockRejectedValue(new Error("storage unavailable"));
		const result = await client.saveDocument({
			id: "a",
			mode: "update",
			content: "<p>No images</p>",
			previous: stored,
			build: () => ({}),
		});
		expect(result.cleanupFailed).toBe(true);
	});
});

describe("deleteDocument", () => {
	it("deletes the document, then every image it references", async () => {
		const result = await client.deleteDocument("a", stored);
		expect(mocks.deleteDoc).toHaveBeenCalledWith({ path: "articles/a" });
		expect(deletedPaths().sort()).toEqual([oldBody.path, oldCover.path].sort());
		expect(result.cleanupFailed).toBe(false);
	});

	it("reports a media cleanup failure after the document is gone", async () => {
		mocks.deleteObject.mockRejectedValue(new Error("storage unavailable"));
		const result = await client.deleteDocument("a", stored);
		expect(mocks.deleteDoc).toHaveBeenCalledOnce();
		expect(result.cleanupFailed).toBe(true);
	});

	it("leaves the images alone when the document cannot be deleted", async () => {
		mocks.deleteDoc.mockRejectedValue(new Error("permission-denied"));
		await expect(client.deleteDocument("a", stored)).rejects.toThrow(
			"permission-denied",
		);
		expect(mocks.deleteObject).not.toHaveBeenCalled();
	});
});
