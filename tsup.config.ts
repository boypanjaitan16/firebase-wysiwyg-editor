import { copyFile } from "node:fs/promises";
import { defineConfig } from "tsup";

export default defineConfig({
	entry: {
		index: "src/index.ts",
		"react/index": "src/react/index.ts",
	},
	format: ["esm"],
	dts: true,
	clean: true,
	sourcemap: true,
	target: "es2022",
	external: [/^@tiptap\//, /^firebase\//, "react", "react-dom"],
	async onSuccess() {
		await copyFile("src/styles.css", "dist/styles.css");
	},
});
