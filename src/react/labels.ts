/** Every string the editor shows, so an app can translate it. */
export type EditorLabels = {
	toolbar: string;
	undo: string;
	redo: string;
	heading: (level: number) => string;
	bold: string;
	italic: string;
	underline: string;
	strike: string;
	code: string;
	highlight: string;
	clearFormatting: string;
	bulletList: string;
	orderedList: string;
	blockquote: string;
	codeBlock: string;
	divider: string;
	alignLeft: string;
	alignCenter: string;
	alignRight: string;
	link: string;
	image: string;
	imageAlt: string;
	table: string;
	codeLanguage: string;
	rowAbove: string;
	rowBelow: string;
	columnLeft: string;
	columnRight: string;
	headerRow: string;
	deleteRow: string;
	deleteColumn: string;
	deleteTable: string;
	placeholder: string;
	linkPrompt: string;
	altTextPrompt: string;
	invalidLink: string;
	selectImage: string;
	imageFailed: string;
	count: (words: number, characters: number) => string;
};

const plural = (value: number, noun: string) =>
	`${value} ${noun}${value === 1 ? "" : "s"}`;

export const defaultLabels: EditorLabels = {
	toolbar: "Formatting",
	undo: "Undo",
	redo: "Redo",
	heading: (level) => `Heading ${level}`,
	bold: "Bold",
	italic: "Italic",
	underline: "Underline",
	strike: "Strikethrough",
	code: "Inline code",
	highlight: "Highlight",
	clearFormatting: "Clear formatting",
	bulletList: "Bulleted list",
	orderedList: "Numbered list",
	blockquote: "Quote",
	codeBlock: "Code block",
	divider: "Divider",
	alignLeft: "Align left",
	alignCenter: "Align center",
	alignRight: "Align right",
	link: "Link",
	image: "Image",
	imageAlt: "Image alt text",
	table: "Table",
	codeLanguage: "Code language",
	rowAbove: "Row above",
	rowBelow: "Row below",
	columnLeft: "Column left",
	columnRight: "Column right",
	headerRow: "Header row",
	deleteRow: "Delete row",
	deleteColumn: "Delete column",
	deleteTable: "Delete table",
	placeholder: "Start writing…",
	linkPrompt: "Link URL",
	altTextPrompt:
		"Image alt text: describe the image for screen readers and search engines",
	invalidLink: "Links must start with http:// or https://.",
	selectImage: "Select an image to edit its alt text.",
	imageFailed: "Could not add the image.",
	count: (words, characters) =>
		`${plural(words, "word")} · ${plural(characters, "character")}`,
};
