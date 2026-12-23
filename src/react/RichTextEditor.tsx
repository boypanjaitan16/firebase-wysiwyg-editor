import CodeBlockLowlight, {
	type CodeBlockLowlightOptions,
} from "@tiptap/extension-code-block-lowlight";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import {
	type AnyExtension,
	EditorContent,
	useEditor,
	useEditorState,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	Bold,
	Captions,
	Code,
	Heading1,
	Heading2,
	Heading3,
	Heading4,
	Heading5,
	Heading6,
	Highlighter,
	ImagePlus,
	Italic,
	Link2,
	List,
	ListOrdered,
	Quote,
	Redo2,
	RemoveFormatting,
	SeparatorHorizontal,
	SquareCode,
	Strikethrough,
	Table,
	Underline,
	Undo2,
} from "lucide-react";
import { useId, useRef } from "react";
import type { EditorClient } from "../client";
import type { PendingImage } from "../types";
import { defaultLabels, type EditorLabels } from "./labels";
import { Toolbar, type ToolbarButton } from "./Toolbar";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type CodeLanguage = { value: string; label: string };

export type CodeBlockOptions = {
	/** A lowlight instance, e.g. `createLowlight(common)`. */
	lowlight: CodeBlockLowlightOptions["lowlight"];
	/** Languages offered while editing a code block. */
	languages?: readonly CodeLanguage[];
	/** Language of a new code block. Default `"plaintext"`. */
	defaultLanguage?: string;
};

/** Asks for a value; return `null` to cancel. */
export type PromptFunction = (
	message: string,
	defaultValue: string,
) => string | null | Promise<string | null>;

export type RichTextEditorProps = {
	/** Supplies the accepted image types and size limit. */
	client: Pick<EditorClient, "accept" | "validateImage">;
	/** HTML. Works as a controlled field, e.g. inside an antd `Form.Item`. */
	value?: string;
	onChange?: (html: string) => void;
	/** Called with each image added; upload it on save with `saveDocument`. */
	onAddImage?: (image: PendingImage) => void;
	/** Called with a message the user should see, e.g. a rejected image. */
	onError?: (message: string) => void;
	/** Heading levels offered in the toolbar. Default `[2, 3, 4]`. */
	headingLevels?: readonly HeadingLevel[];
	/** Syntax-highlighted code blocks. Without it, code blocks are plain. */
	codeBlock?: CodeBlockOptions;
	placeholder?: string;
	/** Extra TipTap extensions, added after the built-in ones. */
	extensions?: AnyExtension[];
	labels?: Partial<EditorLabels>;
	/** Asks for link URLs and alt text. Default `window.prompt`. */
	prompt?: PromptFunction;
	className?: string;
	/** Class for the element around the editable content, e.g. `prose`. */
	contentClassName?: string;
};

const headingIcons = {
	1: Heading1,
	2: Heading2,
	3: Heading3,
	4: Heading4,
	5: Heading5,
	6: Heading6,
};

const defaultHeadingLevels: readonly HeadingLevel[] = [2, 3, 4];

const windowPrompt: PromptFunction = (message, defaultValue) =>
	window.prompt(message, defaultValue);

function errorMessage(reason: unknown, fallback: string) {
	return reason instanceof Error ? reason.message : fallback;
}

function joinClasses(...values: (string | undefined)[]) {
	return values.filter(Boolean).join(" ");
}

export function RichTextEditor({
	client,
	value = "",
	onChange,
	onAddImage,
	onError,
	headingLevels = defaultHeadingLevels,
	codeBlock,
	placeholder,
	extensions = [],
	labels: labelOverrides,
	prompt = windowPrompt,
	className,
	contentClassName,
}: RichTextEditorProps) {
	const labels = { ...defaultLabels, ...labelOverrides };
	const fileInput = useRef<HTMLInputElement>(null);
	const languageLabelId = useId();
	const editor = useEditor({
		extensions: [
			StarterKit.configure({
				...(codeBlock ? { codeBlock: false } : {}),
				heading: { levels: [...headingLevels] },
				link: { openOnClick: false },
			}),
			...(codeBlock
				? [
						CodeBlockLowlight.configure({
							lowlight: codeBlock.lowlight,
							defaultLanguage: codeBlock.defaultLanguage ?? "plaintext",
						}),
					]
				: []),
			Image,
			TableKit.configure({ table: { resizable: false } }),
			TextAlign.configure({ types: ["heading", "paragraph"] }),
			Highlight,
			CharacterCount,
			Placeholder.configure({
				placeholder: placeholder ?? labels.placeholder,
			}),
			...extensions,
		],
		content: value,
		onUpdate: ({ editor: current }) => onChange?.(current.getHTML()),
		editorProps: { attributes: { class: "fbe-prosemirror" } },
	});
	// TipTap does not re-render on selection changes; this keeps active states,
	// contextual controls, and counts current.
	const state = useEditorState({
		editor,
		selector: ({ editor: current }) => {
			if (!current) return null;
			const align = current.isActive({ textAlign: "center" })
				? "center"
				: current.isActive({ textAlign: "right" })
					? "right"
					: "left";
			return {
				canUndo: current.can().undo(),
				canRedo: current.can().redo(),
				bold: current.isActive("bold"),
				italic: current.isActive("italic"),
				underline: current.isActive("underline"),
				strike: current.isActive("strike"),
				code: current.isActive("code"),
				highlight: current.isActive("highlight"),
				heading: (current.isActive("heading")
					? current.getAttributes("heading").level
					: null) as number | null,
				bulletList: current.isActive("bulletList"),
				orderedList: current.isActive("orderedList"),
				blockquote: current.isActive("blockquote"),
				codeBlock: current.isActive("codeBlock"),
				codeLanguage:
					(current.getAttributes("codeBlock").language as string | null) ??
					null,
				link: current.isActive("link"),
				table: current.isActive("table"),
				align,
				words: current.storage.characterCount.words(),
				characters: current.storage.characterCount.characters(),
			};
		},
	});
	if (!editor || !state) return null;

	const chain = () => editor.chain().focus();
	const fail = (message: string) => onError?.(message);

	const addFile = async (file: File) => {
		try {
			client.validateImage(file);
			const url = URL.createObjectURL(file);
			onAddImage?.({ url, file });
			const alt = await prompt(labels.altTextPrompt, "");
			chain()
				.setImage({ src: url, alt: alt?.trim() ?? "" })
				.run();
		} catch (reason) {
			fail(errorMessage(reason, labels.imageFailed));
		}
	};

	const addLink = async () => {
		const current = (editor.getAttributes("link").href as string) ?? "";
		const answer = await prompt(labels.linkPrompt, current);
		if (answer === null) return;
		const href = answer.trim();
		if (href === "") {
			chain().extendMarkRange("link").unsetLink().run();
			return;
		}
		if (!/^https?:\/\//i.test(href)) {
			fail(labels.invalidLink);
			return;
		}
		if (editor.state.selection.empty && !editor.isActive("link")) {
			// Nothing selected to link: insert the URL itself as the link text.
			chain()
				.insertContent({
					type: "text",
					text: href,
					marks: [{ type: "link", attrs: { href } }],
				})
				.run();
			return;
		}
		chain().extendMarkRange("link").setLink({ href }).run();
	};

	const editImageAlt = async () => {
		if (!editor.isActive("image")) {
			fail(labels.selectImage);
			return;
		}
		const answer = await prompt(
			labels.altTextPrompt,
			editor.getAttributes("image").alt ?? "",
		);
		if (answer === null) return;
		chain().updateAttributes("image", { alt: answer.trim() }).run();
	};

	const groups: ToolbarButton[][] = [
		[
			{
				label: labels.undo,
				shortcut: "Mod+Z",
				icon: <Undo2 size={16} />,
				action: () => chain().undo().run(),
				disabled: !state.canUndo,
			},
			{
				label: labels.redo,
				shortcut: "Mod+Shift+Z",
				icon: <Redo2 size={16} />,
				action: () => chain().redo().run(),
				disabled: !state.canRedo,
			},
		],
		headingLevels.map((level) => {
			const Icon = headingIcons[level];
			return {
				label: labels.heading(level),
				shortcut: `Mod+Alt+${level}`,
				icon: <Icon size={16} />,
				action: () => chain().toggleHeading({ level }).run(),
				active: state.heading === level,
			};
		}),
		[
			{
				label: labels.bold,
				shortcut: "Mod+B",
				icon: <Bold size={16} />,
				action: () => chain().toggleBold().run(),
				active: state.bold,
			},
			{
				label: labels.italic,
				shortcut: "Mod+I",
				icon: <Italic size={16} />,
				action: () => chain().toggleItalic().run(),
				active: state.italic,
			},
			{
				label: labels.underline,
				shortcut: "Mod+U",
				icon: <Underline size={16} />,
				action: () => chain().toggleUnderline().run(),
				active: state.underline,
			},
			{
				label: labels.strike,
				shortcut: "Mod+Shift+S",
				icon: <Strikethrough size={16} />,
				action: () => chain().toggleStrike().run(),
				active: state.strike,
			},
			{
				label: labels.code,
				shortcut: "Mod+E",
				icon: <Code size={16} />,
				action: () => chain().toggleCode().run(),
				active: state.code,
			},
			{
				label: labels.highlight,
				shortcut: "Mod+Shift+H",
				icon: <Highlighter size={16} />,
				action: () => chain().toggleHighlight().run(),
				active: state.highlight,
			},
			{
				label: labels.clearFormatting,
				icon: <RemoveFormatting size={16} />,
				action: () => chain().unsetAllMarks().clearNodes().run(),
			},
		],
		[
			{
				label: labels.bulletList,
				shortcut: "Mod+Shift+8",
				icon: <List size={16} />,
				action: () => chain().toggleBulletList().run(),
				active: state.bulletList,
			},
			{
				label: labels.orderedList,
				shortcut: "Mod+Shift+7",
				icon: <ListOrdered size={16} />,
				action: () => chain().toggleOrderedList().run(),
				active: state.orderedList,
			},
			{
				label: labels.blockquote,
				shortcut: "Mod+Shift+B",
				icon: <Quote size={16} />,
				action: () => chain().toggleBlockquote().run(),
				active: state.blockquote,
			},
			{
				label: labels.codeBlock,
				shortcut: "Mod+Alt+C",
				icon: <SquareCode size={16} />,
				action: () => chain().toggleCodeBlock().run(),
				active: state.codeBlock,
			},
			{
				label: labels.divider,
				icon: <SeparatorHorizontal size={16} />,
				action: () => chain().setHorizontalRule().run(),
			},
		],
		[
			{
				label: labels.alignLeft,
				shortcut: "Mod+Shift+L",
				icon: <AlignLeft size={16} />,
				action: () => chain().setTextAlign("left").run(),
				active: state.align === "left",
			},
			{
				label: labels.alignCenter,
				shortcut: "Mod+Shift+E",
				icon: <AlignCenter size={16} />,
				action: () => chain().setTextAlign("center").run(),
				active: state.align === "center",
			},
			{
				label: labels.alignRight,
				shortcut: "Mod+Shift+R",
				icon: <AlignRight size={16} />,
				action: () => chain().setTextAlign("right").run(),
				active: state.align === "right",
			},
		],
		[
			{
				label: labels.link,
				icon: <Link2 size={16} />,
				action: () => void addLink(),
				active: state.link,
			},
			{
				label: labels.image,
				icon: <ImagePlus size={16} />,
				action: () => fileInput.current?.click(),
			},
			{
				label: labels.imageAlt,
				icon: <Captions size={16} />,
				action: () => void editImageAlt(),
			},
			{
				label: labels.table,
				icon: <Table size={16} />,
				action: () =>
					chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
			},
		],
	].filter((buttons) => buttons.length > 0);

	const tableActions = [
		{ label: labels.rowAbove, action: () => chain().addRowBefore().run() },
		{ label: labels.rowBelow, action: () => chain().addRowAfter().run() },
		{ label: labels.columnLeft, action: () => chain().addColumnBefore().run() },
		{ label: labels.columnRight, action: () => chain().addColumnAfter().run() },
		{ label: labels.headerRow, action: () => chain().toggleHeaderRow().run() },
		{
			label: labels.deleteRow,
			action: () => chain().deleteRow().run(),
			danger: true,
		},
		{
			label: labels.deleteColumn,
			action: () => chain().deleteColumn().run(),
			danger: true,
		},
		{
			label: labels.deleteTable,
			action: () => chain().deleteTable().run(),
			danger: true,
		},
	];

	const languages = codeBlock?.languages ?? [];

	return (
		<div className={joinClasses("fbe-editor", className)}>
			<div className="fbe-toolbar">
				<Toolbar label={labels.toolbar} groups={groups} />
				{state.codeBlock && languages.length > 0 && (
					<div className="fbe-context-bar">
						<span id={languageLabelId} className="fbe-context-label">
							{labels.codeLanguage}
						</span>
						<select
							className="fbe-select"
							aria-labelledby={languageLabelId}
							value={
								state.codeLanguage ?? codeBlock?.defaultLanguage ?? "plaintext"
							}
							onChange={(event) =>
								chain()
									.updateAttributes("codeBlock", {
										language: event.target.value,
									})
									.run()
							}
						>
							{languages.map((language) => (
								<option key={language.value} value={language.value}>
									{language.label}
								</option>
							))}
						</select>
					</div>
				)}
				{state.table && (
					<fieldset className="fbe-context-bar fbe-table-bar">
						<legend className="fbe-sr-only">{labels.table}</legend>
						{tableActions.map(({ label, action, danger }) => (
							<button
								key={label}
								type="button"
								className={joinClasses(
									"fbe-text-button",
									danger ? "fbe-danger" : undefined,
								)}
								onMouseDown={(event) => event.preventDefault()}
								onClick={action}
							>
								{label}
							</button>
						))}
					</fieldset>
				)}
			</div>
			<EditorContent
				editor={editor}
				className={joinClasses("fbe-content", contentClassName)}
			/>
			<p className="fbe-footer">
				{labels.count(state.words, state.characters)}
			</p>
			<input
				ref={fileInput}
				type="file"
				accept={client.accept.join(",")}
				className="fbe-file-input"
				hidden
				onChange={(event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (file) void addFile(file);
				}}
			/>
		</div>
	);
}
