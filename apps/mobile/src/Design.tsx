import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";

export const colors = {
	background: "#f0f0f0",
	purple: "#624be3",
	ink: "#171717",
	muted: "#474747",
	error: "#a42735",
};

export const fonts = { light: "Nunito-Light", bold: "Nunito-ExtraBold" };
export const logo = require("../assets/images/splash-icon.png");
export const underline = require("../assets/images/underline.svg");

export function BrandBackground({ lobby = false }: { lobby?: boolean }) {
	const { width } = useWindowDimensions();
	const scale = Math.min(width / 412, 1.25);
	const topWidth = 327.422 * scale;
	const topHeight = 626.747 * scale;
	const bottomWidth = (lobby ? 857.224 : 229.506) * scale;
	const bottomHeight = 452.146 * scale;

	return (
		<View
			pointerEvents="none"
			style={StyleSheet.absoluteFill}>
			<Image
				source={require("../assets/images/wave-top.svg")}
				style={{
					position: "absolute",
					width: topWidth,
					height: topHeight,
					left: (lobby ? 170 : 11.5) * scale - topWidth / 2,
					top: (lobby ? -26.6 : 6.4) * scale - topHeight / 2,
					transform: [{ rotate: lobby ? "50.73deg" : "-5.8deg" }],
				}}
			/>
			<Image
				source={
					lobby
						? require("../assets/images/lobby-wave-bottom.svg")
						: require("../assets/images/auth-wave-bottom.svg")
				}
				style={{
					position: "absolute",
					width: bottomWidth,
					height: bottomHeight,
					right: (lobby ? 159.6 : 28) * scale - bottomWidth / 2,
					bottom: (lobby ? -196.5 : 55) * scale - bottomHeight / 2,
					transform: [{ rotate: lobby ? "132.37deg" : "97.39deg" }, { scaleX: -1 }],
				}}
			/>
		</View>
	);
}

export function Action({
	title,
	accessibilityLabel = title,
	onPress,
	disabled,
	variant = "secondary",
	icon,
	iconSize = 24,
	style,
}: {
	title: string;
	accessibilityLabel?: string;
	onPress: () => void;
	disabled?: boolean;
	variant?: "primary" | "secondary" | "back" | "icon";
	icon?: number;
	iconSize?: number;
	style?: ViewStyle;
}) {
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			accessibilityState={{ disabled }}
			disabled={disabled}
			onPress={onPress}
			style={({ pressed }) => [styles.action, styles[variant], style, (pressed || disabled) && styles.dimmed]}>
			{icon && (variant === "icon" || variant === "back") ? (
				<Image
					source={icon}
					style={{ width: iconSize, height: iconSize }}
				/>
			) : null}
			{variant !== "icon" && (
				<Text
					style={[
						styles.actionText,
						variant === "primary" && styles.primaryText,
						variant === "back" && styles.backText,
					]}>
					{title}
				</Text>
			)}
			{icon && variant === "primary" ? (
				<Image
					source={icon}
					style={{ width: iconSize, height: iconSize }}
				/>
			) : null}
		</Pressable>
	);
}

export function Badge({ icon, children }: { icon: "players" | "clock"; children: ReactNode }) {
	return (
		<View style={styles.badge}>
			<Image
				source={
					icon === "players" ? require("../assets/images/players.svg") : require("../assets/images/clock.svg")
				}
				style={{ width: 15.75, height: 15.75 }}
			/>
			<Text style={styles.badgeText}>{children}</Text>
		</View>
	);
}

export function gameClock(milliseconds: number) {
	const seconds = Math.max(0, Math.floor(milliseconds / 1000));
	const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
	return `${Math.floor(seconds / 3600)}:${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
	action: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		alignSelf: "center",
		minHeight: 44,
		gap: 4,
	},
	primary: {
		backgroundColor: colors.purple,
		alignSelf: "flex-end",
		paddingHorizontal: 14,
		paddingVertical: 7,
		margin: 8,
		borderRadius: 9,
		transform: [{ rotate: "-4.3deg" }],
	},
	secondary: { paddingHorizontal: 14, backgroundColor: "white", borderRadius: 22 },
	back: { paddingHorizontal: 9, backgroundColor: "white", borderRadius: 22 },
	icon: { width: 46 },
	dimmed: { opacity: 0.55 },
	actionText: { color: colors.muted, fontFamily: fonts.light, fontSize: 19, textDecorationLine: "underline" },
	primaryText: { color: "white", fontFamily: fonts.bold, fontSize: 21, textDecorationLine: "none" },
	backText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16, textDecorationLine: "none" },
	badge: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		backgroundColor: colors.purple,
		borderRadius: 20,
		paddingHorizontal: 7,
		paddingVertical: 3,
	},
	badgeText: { fontFamily: fonts.light, color: "white", fontSize: 16 },
});
