import {
	type FirestoreMutationOptions,
	useFirestoreMutation,
} from "@boyboni/firestore-query";
import type { DocumentData } from "firebase/firestore";
import type { EditorClient } from "../client";
import type {
	DeleteDocumentResult,
	SaveDocumentInput,
	SaveDocumentResult,
} from "../types";

export type DeleteDocumentInput = { id: string; stored: DocumentData | null };

type WithInput<TOptions, TVariables, TInput> = TOptions & {
	/** Turns the mutation variables, such as a form's values, into the input. */
	input: (variables: TVariables) => TInput;
};

/**
 * `client.saveDocument` as a mutation. The saved document's firestore-query
 * keys are invalidated after it succeeds. Pass `input` to mutate with your own
 * variables instead of a `SaveDocumentInput`.
 */
export function useSaveDocument<T = DocumentData>(
	client: EditorClient,
	options?: FirestoreMutationOptions<SaveDocumentResult<T>, SaveDocumentInput>,
): ReturnType<
	typeof useFirestoreMutation<SaveDocumentResult<T>, SaveDocumentInput>
>;
export function useSaveDocument<T, TVariables>(
	client: EditorClient,
	options: WithInput<
		FirestoreMutationOptions<SaveDocumentResult<T>, TVariables>,
		TVariables,
		SaveDocumentInput
	>,
): ReturnType<typeof useFirestoreMutation<SaveDocumentResult<T>, TVariables>>;
export function useSaveDocument<T, TVariables>(
	client: EditorClient,
	{
		input = (variables) => variables as SaveDocumentInput,
		...options
	}: Partial<
		WithInput<
			FirestoreMutationOptions<SaveDocumentResult<T>, TVariables>,
			TVariables,
			SaveDocumentInput
		>
	> = {},
) {
	return useFirestoreMutation<SaveDocumentResult<T>, TVariables>({
		...options,
		mutationFn: (variables) => client.saveDocument<T>(input(variables)),
		touches: (variables) => [client.docRef(input(variables).id)],
	});
}

/**
 * `client.deleteDocument` as a mutation. The deleted document's
 * firestore-query keys are updated after it succeeds. Pass `input` to mutate
 * with your own variables instead of a `DeleteDocumentInput`.
 */
export function useDeleteDocument(
	client: EditorClient,
	options?: FirestoreMutationOptions<DeleteDocumentResult, DeleteDocumentInput>,
): ReturnType<
	typeof useFirestoreMutation<DeleteDocumentResult, DeleteDocumentInput>
>;
export function useDeleteDocument<TVariables>(
	client: EditorClient,
	options: WithInput<
		FirestoreMutationOptions<DeleteDocumentResult, TVariables>,
		TVariables,
		DeleteDocumentInput
	>,
): ReturnType<typeof useFirestoreMutation<DeleteDocumentResult, TVariables>>;
export function useDeleteDocument<TVariables>(
	client: EditorClient,
	{
		input = (variables) => variables as DeleteDocumentInput,
		...options
	}: Partial<
		WithInput<
			FirestoreMutationOptions<DeleteDocumentResult, TVariables>,
			TVariables,
			DeleteDocumentInput
		>
	> = {},
) {
	return useFirestoreMutation<DeleteDocumentResult, TVariables>({
		...options,
		mutationFn: (variables) => {
			const { id, stored } = input(variables);
			return client.deleteDocument(id, stored);
		},
		touches: (variables) => [client.docRef(input(variables).id)],
	});
}
