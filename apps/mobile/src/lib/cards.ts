import type { Card, GetDatasetResponse, HideAndSeekDatasetInputFormat } from "@jetlag/shared-types";
import { getCardsMap } from "@jetlag/shared-types";
import type { SymbolViewProps } from "expo-symbols";

type CardIcon = SymbolViewProps["name"];

export type CardTypeStyle = {
	color: string;
	label: string;
	icon: CardIcon;
};

/** Balatro-style accent color, label and icon per card type. */
export const CARD_TYPE_STYLES: Record<Card["type"], CardTypeStyle> = {
	timeBonus: {
		color: "#22d3ee",
		label: "Time bonus",
		icon: { ios: "hourglass", android: "hourglass_bottom", web: "hourglass_bottom" },
	},
	rerollCards: {
		color: "#3b82f6",
		label: "Reroll",
		icon: { ios: "arrow.triangle.2.circlepath", android: "autorenew", web: "autorenew" },
	},
	veto: { color: "#ef4444", label: "Veto", icon: { ios: "hand.raised.fill", android: "pan_tool", web: "pan_tool" } },
	increaseHandSize: {
		color: "#22c55e",
		label: "Hand size",
		icon: { ios: "plus.rectangle.on.rectangle", android: "add_box", web: "add_box" },
	},
	mimic: {
		color: "#9ca3af",
		label: "Mimic",
		icon: { ios: "theatermasks.fill", android: "theater_comedy", web: "theater_comedy" },
	},
	curse: {
		color: "#a855f7",
		label: "Curse",
		icon: { ios: "exclamationmark.triangle.fill", android: "dangerous", web: "dangerous" },
	},
};

export const CARD_FACE = {
	background: "#f7f3e8",
	text: "#1f2937",
	textSecondary: "#6b7280",
	width: 88,
	height: 123,
} as const;

/** Scale factor of the enlarged inspect view relative to CARD_FACE. */
export const CARD_ENLARGE_SCALE = 2.2;

/**
 * Short effect summary shown as the card's bottom badge, e.g. "+60s" for a
 * time bonus or "−2 / +3" for a reroll. Null for types without parameters.
 */
export function cardInfoLine(card: Card): string | null {
	switch (card.type) {
		case "timeBonus":
			return `+${card.seconds}s`;
		case "rerollCards":
			return `−${card.discard} / +${card.draw}`;
		default:
			return null;
	}
}

/**
 * Resolves the dataset's card pool into a map of card id → card definition.
 *
 * The parsed dataset over HTTP serializes the `cards` IdMap as
 * `{__type: "IdMap", values: [[id, card], ...]}`; raw input datasets re-parse
 * client-side via getCardsMap.
 */
export function resolveCards(dataset: GetDatasetResponse): Map<number, Card> {
	const data = dataset.data as Record<string, unknown>;
	const cards = data.cards as unknown;
	const resolved = new Map<number, Card>();

	if (cards && typeof cards === "object" && "__type" in cards && (cards as { __type: unknown }).__type === "IdMap") {
		const values = (cards as { values?: unknown }).values;
		if (!Array.isArray(values)) return resolved;

		for (const entry of values) {
			if (Array.isArray(entry) && typeof entry[0] === "number" && entry[1] && typeof entry[1] === "object") {
				resolved.set(entry[0], entry[1] as Card);
			}
		}
		return resolved;
	}

	// Raw input format — re-parse client-side
	try {
		getCardsMap(data as HideAndSeekDatasetInputFormat).forEach((card, id) => resolved.set(id, card));
	} catch {
		// Unparsable cards section — leave the pool empty
	}
	return resolved;
}
