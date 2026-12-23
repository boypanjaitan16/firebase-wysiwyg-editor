import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		globals: true,
		environment: "jsdom",
		testTimeout: 15_000,
		setupFiles: ["./src/test/setup.ts"],
		server: {
			deps: {
				// Run firestore-query through Vite so tests that mock
				// "firebase/firestore" also mock the calls it makes.
				inline: ["@boyboni/firestore-query"],
			},
		},
		include: ["src/**/*.test.{ts,tsx}"],
	},
});
