import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { common, createLowlight } from "lowlight";
import { beforeEach, expect, it, vi } from "vitest";
import { createEditorClient } from "../client";
import { RichTextEditor, type RichTextEditorProps } from "./RichTextEditor";

// ProseMirror measures the selection to scroll it into view; jsdom has no layout.
const emptyRects = () =>
	Object.assign([], { item: () => null }) as unknown as DOMRectList;
Range.prototype.getClientRects = emptyRects;
Range.prototype.getBoundingClientRect = () => new DOMRect();

const client = createEditorClient({
	firestore: () => ({}) as never,
	storage: () => ({}) as never,
	collection: "articles",
});
const codeBlock = {
	lowlight: createLowlight(common),
	languages: [
		{ value: "plaintext", label: "Plain text" },
		{ value: "typescript", label: "TypeScript" },
	],
};

beforeEach(() => {
	vi.restoreAllMocks();
	URL.createObjectURL = vi.fn(() => "blob:image");
});

function renderEditor(
	content = "<p>Body</p>",
	props: Partial<RichTextEditorProps> = {},
) {
	const onChange = vi.fn();
	const onError = vi.fn();
	const onAddImage = vi.fn();
	const view = render(
		<RichTextEditor
			client={client}
			value={content}
			onChange={onChange}
			onAddImage={onAddImage}
			onError={onError}
			codeBlock={codeBlock}
			{...props}
		/>,
	);
	return { ...view, onChange, onError, onAddImage };
}

/** Selects the whole document, as Ctrl+A does, so toolbar commands apply to it. */
async function selectAll(container: HTMLElement) {
	const content = container.querySelector<HTMLElement>(".ProseMirror");
	if (!content) throw new Error("Editor content missing.");
	content.focus();
	await userEvent.keyboard("{Control>}a{/Control}");
}

it("offers headings from level 2 by default", async () => {
	renderEditor();
	expect(
		await screen.findByRole("button", { name: "Heading 2" }),
	).toBeVisible();
	expect(screen.getByRole("button", { name: "Heading 3" })).toBeVisible();
	expect(screen.getByRole("button", { name: "Heading 4" })).toBeVisible();
	expect(screen.queryByRole("button", { name: "Heading 1" })).toBeNull();
});

it("offers the configured heading levels", async () => {
	const { container, onChange } = renderEditor("<p>Body</p>", {
		headingLevels: [1, 2],
	});
	await screen.findByRole("toolbar");
	container.querySelector<HTMLElement>(".ProseMirror")?.focus();
	await userEvent.click(
		await screen.findByRole("button", { name: "Heading 1" }),
	);
	expect(onChange.mock.lastCall?.[0]).toContain("<h1>Body</h1>");
	expect(screen.getByRole("button", { name: "Heading 1" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	expect(screen.queryByRole("button", { name: "Heading 3" })).toBeNull();
});

it.each([
	["Bold", "<strong>Body</strong>"],
	["Italic", "<em>Body</em>"],
	["Underline", "<u>Body</u>"],
	["Strikethrough", "<s>Body</s>"],
	["Inline code", "<code>Body</code>"],
	["Highlight", "<mark>Body</mark>"],
])("applies %s to the selection", async (label, html) => {
	const { container, onChange } = renderEditor();
	await screen.findByRole("toolbar");
	await selectAll(container);
	const button = screen.getByRole("button", { name: label });
	expect(button).toHaveAttribute("aria-pressed", "false");
	await userEvent.click(button);
	expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining(html));
	expect(button).toHaveAttribute("aria-pressed", "true");
});

it("turns a paragraph into a code block and sets its language", async () => {
	const { onChange } = renderEditor("<p>const a = 1;</p>");
	await userEvent.click(
		await screen.findByRole("button", { name: "Code block" }),
	);
	expect(onChange.mock.lastCall?.[0]).toContain(
		'<pre><code class="language-plaintext">const a = 1;</code></pre>',
	);
	await userEvent.selectOptions(
		screen.getByRole("combobox", { name: "Code language" }),
		"typescript",
	);
	expect(onChange.mock.lastCall?.[0]).toContain(
		'<pre><code class="language-typescript">const a = 1;</code></pre>',
	);
});

it("uses plain code blocks without a language picker when not configured", async () => {
	const { onChange } = renderEditor("<p>const a = 1;</p>", {
		codeBlock: undefined,
	});
	await userEvent.click(
		await screen.findByRole("button", { name: "Code block" }),
	);
	expect(onChange.mock.lastCall?.[0]).toContain("<pre><code>const a = 1;");
	expect(screen.queryByRole("combobox", { name: "Code language" })).toBeNull();
});

it("inserts a table and shows table controls while editing it", async () => {
	const { onChange } = renderEditor();
	expect(screen.queryByRole("group", { name: "Table" })).toBeNull();
	await userEvent.click(await screen.findByRole("button", { name: "Table" }));
	expect(onChange.mock.lastCall?.[0]).toContain("<table");
	expect(onChange.mock.lastCall?.[0]).toContain("<th");
	const controls = screen.getByRole("group", { name: "Table" });
	await userEvent.click(
		within(controls).getByRole("button", { name: "Row below" }),
	);
	expect(onChange.mock.lastCall?.[0].match(/<tr>/g)).toHaveLength(4);
	await userEvent.click(
		within(controls).getByRole("button", { name: "Delete table" }),
	);
	expect(onChange.mock.lastCall?.[0]).not.toContain("<table");
	expect(screen.queryByRole("group", { name: "Table" })).toBeNull();
});

it("aligns text and adds a divider", async () => {
	const { onChange } = renderEditor();
	await userEvent.click(
		await screen.findByRole("button", { name: "Align center" }),
	);
	expect(onChange).toHaveBeenLastCalledWith(
		'<p style="text-align: center;">Body</p>',
	);
	await userEvent.click(screen.getByRole("button", { name: "Divider" }));
	expect(onChange.mock.lastCall?.[0]).toContain("<hr>");
});

it("undoes and redoes changes", async () => {
	const { onChange } = renderEditor();
	const undo = await screen.findByRole("button", { name: "Undo" });
	expect(undo).toBeDisabled();
	await userEvent.click(screen.getByRole("button", { name: "Align right" }));
	expect(onChange).toHaveBeenLastCalledWith(
		'<p style="text-align: right;">Body</p>',
	);
	await userEvent.click(undo);
	expect(onChange).toHaveBeenLastCalledWith("<p>Body</p>");
	await userEvent.click(screen.getByRole("button", { name: "Redo" }));
	expect(onChange).toHaveBeenLastCalledWith(
		'<p style="text-align: right;">Body</p>',
	);
});

it("prefills the link prompt with the current link", async () => {
	const prompt = vi.spyOn(window, "prompt").mockReturnValue("");
	const { container, onChange } = renderEditor(
		'<p><a href="https://example.com">Site</a></p>',
	);
	await screen.findByRole("toolbar");
	await selectAll(container);
	await userEvent.click(screen.getByRole("button", { name: "Link" }));
	expect(prompt).toHaveBeenCalledWith("Link URL", "https://example.com");
	await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("<p>Site</p>"));
});

it("inserts a link as its own text when nothing is selected", async () => {
	vi.spyOn(window, "prompt").mockReturnValue("https://example.com");
	const { onChange } = renderEditor("<p></p>");
	await userEvent.click(await screen.findByRole("button", { name: "Link" }));
	await waitFor(() =>
		expect(onChange.mock.lastCall?.[0]).toMatch(
			/<a [^>]*href="https:\/\/example\.com"[^>]*>https:\/\/example\.com<\/a>/,
		),
	);
});

it("rejects links that are not http or https", async () => {
	vi.spyOn(window, "prompt").mockReturnValue("javascript:alert(1)");
	const { onError } = renderEditor();
	await userEvent.click(await screen.findByRole("button", { name: "Link" }));
	await waitFor(() =>
		expect(onError).toHaveBeenCalledWith(
			"Links must start with http:// or https://.",
		),
	);
});

it("asks through a custom prompt and shows custom labels", async () => {
	const prompt = vi.fn(async () => "https://example.com");
	const { onChange } = renderEditor("<p></p>", {
		prompt,
		labels: { link: "Tautan", linkPrompt: "URL tautan" },
	});
	await userEvent.click(await screen.findByRole("button", { name: "Tautan" }));
	expect(prompt).toHaveBeenCalledWith("URL tautan", "");
	await waitFor(() =>
		expect(onChange.mock.lastCall?.[0]).toContain('href="https://example.com"'),
	);
});

it("counts words and characters", async () => {
	renderEditor("<p>One two three</p>");
	expect(
		await screen.findByText("3 words · 13 characters"),
	).toBeInTheDocument();
});

it("asks for alt text when an image is added and reports it as pending", async () => {
	const prompt = vi
		.spyOn(window, "prompt")
		.mockReturnValue("  A red building facade  ");
	const { container, onChange, onAddImage } = renderEditor();
	const input = container.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error("File input missing.");
	expect(input).toHaveAttribute(
		"accept",
		"image/jpeg,image/png,image/webp,image/gif",
	);
	const file = new File(["image"], "IMG_1234.png", { type: "image/png" });
	await userEvent.upload(input, file);
	expect(onAddImage).toHaveBeenCalledWith({ url: "blob:image", file });
	expect(prompt).toHaveBeenCalledWith(expect.stringMatching(/alt text/i), "");
	await waitFor(() =>
		expect(onChange).toHaveBeenLastCalledWith(
			expect.stringContaining('alt="A red building facade"'),
		),
	);
	expect(onChange.mock.lastCall?.[0]).not.toContain("IMG_1234.png");
});

it("reports an image the client rejects", async () => {
	const { container, onError, onAddImage } = renderEditor();
	const input = container.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error("File input missing.");
	await userEvent.upload(
		input,
		new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", {
			type: "image/png",
		}),
	);
	await waitFor(() =>
		expect(onError).toHaveBeenCalledWith("Images must be 5 MB or smaller."),
	);
	expect(onAddImage).not.toHaveBeenCalled();
});

it("explains how to edit alt text when no image is selected", async () => {
	const { onError } = renderEditor();
	await userEvent.click(
		await screen.findByRole("button", { name: "Image alt text" }),
	);
	expect(onError).toHaveBeenCalledWith("Select an image to edit its alt text.");
});

it("keeps the toolbar sticky outside any scroll container", async () => {
	const { container } = renderEditor();
	const toolbar = await screen.findByRole("toolbar");
	expect(within(toolbar).getByRole("button", { name: "Bold" })).toBeVisible();
	const sticky = toolbar.parentElement;
	expect(sticky).toHaveClass("fbe-toolbar");
	expect(sticky?.parentElement).toBe(container.querySelector(".fbe-editor"));
});
