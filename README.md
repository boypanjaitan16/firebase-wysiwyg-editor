# @boyboni/firebase-wysiwyg-editor

A TipTap WYSIWYG editor for React. Its images go to Firebase Storage and its documents to Firestore:

- Images added in the editor stay local (`blob:` URLs) until the document is saved.
- On save, the images the content still uses are uploaded, their URLs replace the `blob:` URLs, and the document is written.
- After a successful write, images the document no longer uses are deleted. If an upload or the write fails, the images uploaded by that save are deleted and the stored ones are left alone.

Mutation hooks for TanStack Query are built on [`@boyboni/firestore-query`](https://github.com/boypanjaitan16/firestore-query).

[![npm](https://img.shields.io/npm/v/@boyboni/firebase-wysiwyg-editor)](https://www.npmjs.com/package/@boyboni/firebase-wysiwyg-editor) [![CI](https://github.com/boypanjaitan16/firebase-wysiwyg-editor/actions/workflows/ci.yml/badge.svg)](https://github.com/boypanjaitan16/firebase-wysiwyg-editor/actions/workflows/ci.yml)

## Install

```sh
pnpm add @boyboni/firebase-wysiwyg-editor firebase react react-dom @tanstack/react-query @boyboni/firestore-query
# For syntax-highlighted code blocks:
pnpm add lowlight
```

The package is ESM only and ships its own type declarations.

## Compatibility

| Peer                       | Range                | Tested in CI       |
| -------------------------- | -------------------- | ------------------ |
| `firebase`                 | `>=10 <14`           | 10, 11, 12, 13     |
| `react`, `react-dom`       | `>=18`               | 18, 19             |
| `@tanstack/react-query`    | `^5.101.0`           | 5.101.0 and latest |
| `@boyboni/firestore-query` | `^0.1.0`             | 0.1                |
| `lowlight` (optional)      | `^2.0.0 \|\| ^3.0.0` | 3                  |

The editor is built on TipTap 3, which ships as a dependency.

## Setup

Create one client per collection:

```ts
import { createEditorClient } from "@boyboni/firebase-wysiwyg-editor";

export const articleEditor = createEditorClient({
  firestore: () => getFirestore(app), // an instance, or a getter called on first use
  storage: () => getStorage(app),
  collection: "articles",
  fields: {
    content: "contentHtml", // default "content"
    images: "bodyImages", // default "images"
    attachments: { cover: "cover" }, // single-image fields; none by default
  },
  images: {
    accept: ["image/jpeg", "image/png", "image/webp", "image/gif"], // default
    maxBytes: 5 * 1024 * 1024, // default
    // Default: `${collection}/${docId}/${slot}/${crypto.randomUUID()}.${extension}`
    path: ({ collection, docId, slot, extension }) => `...`,
  },
});
```

`slot` is `"body"` for images in the content, or the attachment name (`"cover"`). Your Storage rules must allow the editor to write and delete those paths. Your Firestore rules must allow writes to the collection.

Import the stylesheet once:

```ts
import "@boyboni/firebase-wysiwyg-editor/styles.css";
```

## Editor

```tsx
import {
  RichTextEditor,
  usePendingImages,
} from "@boyboni/firebase-wysiwyg-editor/react";
import { common, createLowlight } from "lowlight";

const lowlight = createLowlight(common);

function Body({ value, onChange }) {
  const { pendingImages, add } = usePendingImages();
  return (
    <RichTextEditor
      client={articleEditor}
      value={value}
      onChange={onChange}
      onAddImage={add}
      onError={(message) => toast(message)}
      codeBlock={{
        lowlight,
        languages: [
          { value: "plaintext", label: "Plain text" },
          { value: "typescript", label: "TypeScript" },
        ],
      }}
    />
  );
}
```

`value` and `onChange` carry HTML, so the editor works as a controlled field, for example inside an antd `Form.Item`.

| Prop                            | Default            |                                                                                            |
| ------------------------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `client`                        | required           | Supplies the accepted image types and size limit.                                          |
| `value`, `onChange`             | `""`               | The HTML.                                                                                  |
| `onAddImage`                    |                    | Called with each `{ url, file }` added; pass the list to `saveDocument`.                   |
| `onError`                       |                    | Called with a message to show, such as a rejected image or link.                           |
| `headingLevels`                 | `[2, 3, 4]`        | Heading levels offered in the toolbar.                                                     |
| `codeBlock`                     | plain code blocks  | `{ lowlight, languages?, defaultLanguage? }` for highlighted blocks and a language picker. |
| `placeholder`                   | `"Start writing…"` |                                                                                            |
| `extensions`                    | `[]`               | Extra TipTap extensions.                                                                   |
| `labels`                        | English            | Any of the strings in `defaultLabels`, for translation.                                    |
| `prompt`                        | `window.prompt`    | Asks for link URLs and alt text; may return a promise.                                     |
| `className`, `contentClassName` |                    | Classes for the frame and for the element around the content (e.g. `prose`).               |

The toolbar has undo/redo, headings, bold, italic, underline, strikethrough, inline code, highlight, clear formatting, lists, quote, code block, divider, alignment, link, image, image alt text, and table. Table controls appear while the cursor is in a table, and the language picker appears while it is in a code block.

`usePendingImages()` returns `{ pendingImages, add, clear }` and revokes the `blob:` URLs on unmount.

## Saving

```ts
const result = await articleEditor.saveDocument<Article>({
  id: "my-article",
  mode: "create", // "create" fails with EditorError "already-exists"; "update" uses updateDoc
  content: html,
  pendingImages,
  previous: storedArticle ?? null, // the stored document, to find images to keep or delete
  attachments: { cover: coverFile }, // File uploads, StoredImage keeps, null removes, omitted keeps
  build: ({ content, images, attachments }) => ({
    title,
    updatedAt: new Date().toISOString(),
  }),
});
result.data; // the document as written
result.cleanupFailed; // true when an unused image could not be deleted
```

`build` returns the rest of the document; the content, images, and attachment fields are set on top of it.

`<img>` elements whose `src` is neither a stored image nor a pending one are removed on save, so the content only references images the package manages.

`deleteDocument(id, stored)` deletes the document, then every image it references, and resolves with `{ cleanupFailed }`.

The client also exposes `validateImage`, `uploadImage`, `deleteImage`, `prepareContent`, and `docRef` for custom flows.

### Hooks

```ts
import {
  useDeleteDocument,
  useSaveDocument,
} from "@boyboni/firebase-wysiwyg-editor/react";

const save = useSaveDocument<Article>(articleEditor, { onSuccess });
save.mutate(saveDocumentInput);

// Mutate with your own variables:
const save = useSaveDocument<Article, ArticleForm>(articleEditor, {
  input: (form) => toSaveDocumentInput(form),
});
const remove = useDeleteDocument<Article>(articleEditor, {
  input: (article) => ({ id: article.id, stored: article }),
});
```

Both hooks invalidate the written document's firestore-query keys, and they accept the usual mutation options.

## Errors

The package throws `EditorError` with a `code`: `unsupported-image`, `image-too-large`, or `already-exists`. Test for one with `isEditorError(error, "already-exists")`. Firebase errors pass through unchanged.

## Theming

`styles.css` styles the frame, toolbar, contextual bars, and footer, using `.fbe-*` classes. Set these variables on `:root`, `.fbe-editor`, or any ancestor:

| Variable           | Default                                                           |
| ------------------ | ----------------------------------------------------------------- |
| `--fbe-bg`         | `#ffffff`                                                         |
| `--fbe-fg`         | `#111111`                                                         |
| `--fbe-muted`      | `#696762`                                                         |
| `--fbe-border`     | `rgb(17 17 17 / 0.3)`                                             |
| `--fbe-divider`    | `rgb(17 17 17 / 0.15)`                                            |
| `--fbe-hover-bg`   | `rgb(17 17 17 / 0.06)`                                            |
| `--fbe-active-bg`  | `rgb(17 17 17 / 0.1)`                                             |
| `--fbe-accent`     | `#2563eb`                                                         |
| `--fbe-danger`     | `#dc2626`                                                         |
| `--fbe-radius`     | `6px`                                                             |
| `--fbe-sticky-top` | `0px`: offset of the sticky toolbar, e.g. a fixed header's height |
| `--fbe-min-height` | `320px`                                                           |

The stylesheet does not style the content itself (headings, lists, tables, code). Use your own typography, such as Tailwind's `prose`, through `contentClassName`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
