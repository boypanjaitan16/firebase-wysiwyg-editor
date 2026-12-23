import { attachFirestoreListeners } from "@boyboni/firestore-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { EditorClient } from "../client";
import { useDeleteDocument, useSaveDocument } from "./useDocumentMutations";

const client = {
	docRef: vi.fn((id: string) => ({
		id,
		path: `articles/${id}`,
		parent: { id: "articles", path: "articles", parent: null },
		type: "document",
	})),
	saveDocument: vi.fn(),
	deleteDocument: vi.fn(),
} as unknown as EditorClient & {
	saveDocument: ReturnType<typeof vi.fn>;
	deleteDocument: ReturnType<typeof vi.fn>;
};

function wrapper({ children }: { children: ReactNode }) {
	const queryClient = new QueryClient();
	attachFirestoreListeners(queryClient);
	return (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	);
}

beforeEach(() => {
	vi.clearAllMocks();
	client.saveDocument.mockResolvedValue({
		data: { id: "a" },
		cleanupFailed: false,
	});
	client.deleteDocument.mockResolvedValue({ cleanupFailed: false });
});

it("saves through the client and hands the result to onSuccess", async () => {
	const onSuccess = vi.fn();
	const { result } = renderHook(() => useSaveDocument(client, { onSuccess }), {
		wrapper,
	});
	const input = {
		id: "a",
		mode: "create" as const,
		content: "<p>Hi</p>",
		previous: null,
		build: () => ({}),
	};
	await act(() => result.current.mutateAsync(input));
	expect(client.saveDocument).toHaveBeenCalledWith(input);
	expect(client.docRef).toHaveBeenCalledWith("a");
	expect(onSuccess.mock.calls[0][0]).toEqual({
		data: { id: "a" },
		cleanupFailed: false,
	});
});

it("maps custom variables with input", async () => {
	const { result } = renderHook(
		() =>
			useDeleteDocument(client, {
				input: (article: { id: string; title: string }) => ({
					id: article.id,
					stored: article,
				}),
			}),
		{ wrapper },
	);
	const article = { id: "a", title: "Note" };
	await act(() => result.current.mutateAsync(article));
	expect(client.deleteDocument).toHaveBeenCalledWith("a", article);
});
