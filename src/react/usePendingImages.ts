import { useCallback, useEffect, useRef, useState } from "react";
import type { PendingImage } from "../types";

/**
 * Tracks the images added in the editor until the document is saved, and
 * revokes their `blob:` URLs when the component unmounts.
 */
export function usePendingImages() {
	const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
	const all = useRef<PendingImage[]>([]);

	useEffect(
		() => () => {
			for (const image of all.current) URL.revokeObjectURL(image.url);
			all.current = [];
		},
		[],
	);

	const add = useCallback((image: PendingImage) => {
		all.current.push(image);
		setPendingImages((current) => [...current, image]);
	}, []);

	/** Forgets the images, e.g. after a save; their URLs stay valid until unmount. */
	const clear = useCallback(() => setPendingImages([]), []);

	return { pendingImages, add, clear };
}
