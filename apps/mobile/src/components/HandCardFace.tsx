import { CARD_ENLARGE_SCALE, CARD_FACE, CARD_TYPE_STYLES, cardInfoLine } from "@/lib/cards";
import type { Card } from "@jetlag/shared-types";
import { SymbolView } from "expo-symbols";
import { StyleSheet, Text, View } from "react-native";

type HandCardFaceProps = {
	card: Card;
	/** Enlarged view: shows the description and larger type. */
	large?: boolean;
};

/**
 * The Balatro-style card face: cream body, thick colored border and header
 * band per card type, type icon, name and an effect badge. Pure visual —
 * gestures and animation live in the card's containers.
 */
export function HandCardFace({ card, large = false }: HandCardFaceProps) {
	const style = CARD_TYPE_STYLES[card.type];
	const info = cardInfoLine(card);

	return (
		<View style={[faceStyles.card, large && faceStyles.cardLarge, { borderColor: style.color }]}>
			<View style={[faceStyles.band, large && faceStyles.bandLarge, { backgroundColor: style.color }]}>
				<SymbolView
					name={style.icon}
					size={large ? 26 : 16}
					weight="bold"
					tintColor="#f7f3e8"
				/>
				{large && <Text style={faceStyles.bandLabel}>{style.label}</Text>}
			</View>
			<View style={[faceStyles.body, large && faceStyles.bodyLarge]}>
				<Text
					style={[faceStyles.name, large && faceStyles.nameLarge]}
					numberOfLines={large ? 3 : 2}>
					{card.name}
				</Text>
				{large && <Text style={faceStyles.description}>{card.description}</Text>}
			</View>
			{info && (
				<View style={faceStyles.infoPill}>
					<Text style={faceStyles.infoText}>{info}</Text>
				</View>
			)}
		</View>
	);
}

const faceStyles = StyleSheet.create({
	card: {
		width: CARD_FACE.width,
		height: CARD_FACE.height,
		backgroundColor: CARD_FACE.background,
		borderWidth: 3,
		borderRadius: 10,
		overflow: "hidden",
	},
	cardLarge: {
		width: CARD_FACE.width * CARD_ENLARGE_SCALE,
		height: CARD_FACE.height * CARD_ENLARGE_SCALE,
		borderWidth: 4,
		borderRadius: 18,
	},
	band: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		height: 26,
	},
	bandLarge: {
		height: 52,
	},
	bandLabel: {
		color: "#f7f3e8",
		fontSize: 14,
		fontWeight: "800",
		letterSpacing: 1,
		textTransform: "uppercase",
	},
	body: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 6,
		gap: 6,
	},
	bodyLarge: {
		paddingHorizontal: 14,
		gap: 10,
	},
	name: {
		fontSize: 11,
		fontWeight: "800",
		color: CARD_FACE.text,
		textAlign: "center",
	},
	nameLarge: {
		fontSize: 22,
	},
	description: {
		fontSize: 11,
		lineHeight: 15,
		color: CARD_FACE.textSecondary,
		textAlign: "center",
	},
	infoPill: {
		position: "absolute",
		bottom: 5,
		alignSelf: "center",
		backgroundColor: CARD_FACE.text,
		opacity: 0.92,
		paddingHorizontal: 7,
		paddingVertical: 2,
		borderRadius: 8,
	},
	infoText: {
		fontSize: 9,
		fontWeight: "700",
		color: "#f7f3e8",
		fontVariant: ["tabular-nums"],
	},
});
