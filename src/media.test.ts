import { beforeEach, expect, it, vi } from "vitest";
import { createEditorClient } from "./client";
import { isEditorError } from "./errors";

const mocks = vi.hoisted(() => ({
	uploadBytes: vi.fn(),
	getDownloadURL: vi.fn(),
	deleteObject: vi.fn(),
	ref: vi.fn((_storage: unknown, path: string) => ({ fullPath: path })),
}));
vi.mock("firebase/storage", () => ({
	uploadBytes: mocks.uploadBytes,
	getDownloadURL: mocks.getDownloadURL,
	deleteObject: mocks.deleteObject,
	ref: mocks.ref,
}));

const client = createEditorClient({
	firestore: () => ({}) as never,
	storage: () => ({}) as never,
	collection: "articles",
});
const png = (name = "image.png") =>
	new File(["x"], name, { type: "image/png" });

beforeEach(() => {
	vi.clearAllMocks();
	mocks.uploadBytes.mockResolvedValue(undefined);
	mocks.deleteObject.mockResolvedValue(undefined);
	mocks.getDownloadURL.mockImplementation(
		async (reference) => `https://example.test/${reference.fullPath}`,
	);
});

it("rejects unsupported and oversized images before upload", () => {
	expect(() =>
		client.validateImage(
			new File(["x"], "test.svg", { type: "image/svg+xml" }),
		),
	).toThrow("Unsupported image format.");
	try {
		client.validateImage(
			new File([new Uint8Array(5 * 1024 * 1024 + 1)], "test.png", {
				type: "image/png",
			}),
		);
		expect.unreachable();
	} catch (error) {
		expect(isEditorError(error, "image-too-large")).toBe(true);
		expect((error as Error).message).toBe("Images must be 5 MB or smaller.");
	}
});

it("follows the configured types, size limit, and path", async () => {
	const custom = createEditorClient({
		firestore: () => ({}) as never,
		storage: () => ({}) as never,
		collection: "posts",
		images: {
			accept: ["image/webp"],
			maxBytes: 512,
			path: ({ docId, slot, extension }) =>
				`media/${docId}-${slot}.${extension}`,
		},
	});
	expect(() => custom.validateImage(png())).toThrow();
	expect(() =>
		custom.validateImage(
			new File([new Uint8Array(513)], "a.webp", { type: "image/webp" }),
		),
	).toThrow("Images must be 1 KB or smaller.");
	const image = await custom.uploadImage(
		"post",
		"body",
		new File(["x"], "a.webp", { type: "image/webp" }),
	);
	expect(image.path).toBe("media/post-body.webp");
});

it("stores images under the collection, document, and slot by default", async () => {
	const image = await client.uploadImage("note", "cover", png());
	expect(image.path).toMatch(/^articles\/note\/cover\/[\w-]+\.png$/);
	expect(image.url).toBe(`https://example.test/${image.path}`);
	expect(mocks.uploadBytes).toHaveBeenCalledWith(
		expect.anything(),
		expect.any(File),
		{
			contentType: "image/png",
		},
	);
});

it("deletes the object when its download URL cannot be read", async () => {
	mocks.getDownloadURL.mockRejectedValue(new Error("no url"));
	await expect(client.uploadImage("note", "body", png())).rejects.toThrow(
		"no url",
	);
	expect(mocks.deleteObject).toHaveBeenCalledOnce();
});

it("uploads a reused image once and points the content at Storage", async () => {
	const result = await client.prepareContent({
		docId: "article",
		html: '<p><img src="blob:one"><img src="blob:one"></p>',
		pendingImages: [{ url: "blob:one", file: png() }],
	});
	expect(mocks.uploadBytes).toHaveBeenCalledOnce();
	expect(result.images).toHaveLength(1);
	expect(result.newImages).toEqual(result.images);
	expect(result.html).not.toContain("blob:one");
	expect(result.html).toContain(result.images[0].url);
});

it("keeps stored images, drops unknown ones, and lists the unused", async () => {
	const kept = { path: "articles/a/body/kept.png", url: "https://kept" };
	const gone = { path: "articles/a/body/gone.png", url: "https://gone" };
	const result = await client.prepareContent({
		docId: "a",
		html: '<p><img src="https://kept"><img src="https://elsewhere.test/x.png"></p>',
		previousImages: [kept, gone],
	});
	expect(mocks.uploadBytes).not.toHaveBeenCalled();
	expect(result.images).toEqual([kept]);
	expect(result.obsoleteImages).toEqual([gone]);
	expect(result.html).toBe('<p><img src="https://kept"></p>');
});

it("deletes a prior upload when a later image upload fails", async () => {
	mocks.uploadBytes
		.mockResolvedValueOnce(undefined)
		.mockRejectedValueOnce(new Error("upload failed"));
	await expect(
		client.prepareContent({
			docId: "article",
			html: '<p><img src="blob:one"><img src="blob:two"></p>',
			pendingImages: [
				{ url: "blob:one", file: png() },
				{ url: "blob:two", file: png() },
			],
		}),
	).rejects.toThrow("upload failed");
	expect(mocks.deleteObject).toHaveBeenCalledOnce();
});
