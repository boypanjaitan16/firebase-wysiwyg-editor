import type { ReactNode } from "react";

export type ToolbarButton = {
	label: string;
	icon: ReactNode;
	action: () => void;
	/** Keys shown in the tooltip, with `Mod` standing for Ctrl or ⌘. */
	shortcut?: string;
	/** Set for buttons that toggle formatting; drives `aria-pressed`. */
	active?: boolean;
	disabled?: boolean;
};

const isApple =
	typeof navigator !== "undefined" &&
	/Mac|iPhone|iPad/.test(navigator.userAgent);

function shortcutLabel(shortcut: string) {
	return shortcut.replace("Mod", isApple ? "⌘" : "Ctrl");
}

/** Button groups separated by dividers, in one row that wraps or scrolls. */
export function Toolbar({
	label,
	groups,
}: {
	label: string;
	groups: ToolbarButton[][];
}) {
	return (
		<div role="toolbar" aria-label={label} className="fbe-toolbar-row">
			{groups.map((buttons, index) => (
				<div key={buttons[0]?.label ?? index} className="fbe-toolbar-group">
					{index > 0 && <span aria-hidden="true" className="fbe-divider" />}
					{buttons.map((button) => (
						<button
							key={button.label}
							type="button"
							className="fbe-button"
							aria-label={button.label}
							aria-pressed={button.active}
							title={
								button.shortcut
									? `${button.label} (${shortcutLabel(button.shortcut)})`
									: button.label
							}
							disabled={button.disabled}
							onMouseDown={(event) => event.preventDefault()}
							onClick={button.action}
						>
							{button.icon}
						</button>
					))}
				</div>
			))}
		</div>
	);
}
