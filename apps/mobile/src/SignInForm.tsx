import { Image } from "expo-image";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Text, TextInput, View, useWindowDimensions, type TextInputProps } from "react-native";
import { fonts, logo, themedStyles, underline, useTheme } from "./Design";

export function FormCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
	const styles = useStyles();
	const { width } = useWindowDimensions();
	const backingWidth = Math.min(316.018, width - 76);
	return (
		<View style={styles.card}>
			<Image
				source={require("../assets/images/auth-logo-backing.svg")}
				style={[styles.backing, { width: backingWidth, height: backingWidth * (184.483 / 316.018) }]}
			/>
			<View style={styles.paper}>
				<View style={styles.intro}>
					<Text
						accessibilityRole="header"
						style={styles.heading}>
						{title}
					</Text>
					<Image
						source={underline}
						style={styles.underline}
					/>
					<Text style={styles.subtitle}>{subtitle}</Text>
				</View>
				<View style={styles.form}>{children}</View>
			</View>
			<Image
				source={logo}
				style={styles.logo}
			/>
		</View>
	);
}

export function FormField({ label, ...props }: TextInputProps & { label: string; ref?: ComponentProps<typeof TextInput>["ref"] }) {
	const styles = useStyles();
	const { colors, isDark } = useTheme();
	const [focused, setFocused] = useState(false);
	return (
		<View>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				{...props}
				accessibilityLabel={label}
				placeholderTextColor={colors.placeholder}
				keyboardAppearance={isDark ? "dark" : "light"}
				selectionColor={colors.accent}
				onFocus={(event) => {
					setFocused(true);
					props.onFocus?.(event);
				}}
				onBlur={(event) => {
					setFocused(false);
					props.onBlur?.(event);
				}}
				style={[styles.input, focused && { borderColor: colors.accent, borderWidth: 1 }]}
			/>
		</View>
	);
}

const useStyles = themedStyles((colors) => ({
	card: { width: "100%", maxWidth: 348, paddingTop: 116 },
	backing: { position: "absolute", top: 0, alignSelf: "center" },
	logo: { position: "absolute", top: 6, alignSelf: "center", width: 131, height: 131 },
	paper: { backgroundColor: colors.surface, borderRadius: 21, padding: 20, paddingTop: 23, gap: 29 },
	intro: { gap: 2 },
	heading: { color: colors.ink, fontFamily: fonts.bold, fontSize: 32 },
	underline: { width: 61.502, height: 3, marginTop: -5, marginLeft: 2 },
	subtitle: { color: colors.subtle, fontFamily: fonts.light, fontSize: 21 },
	form: { gap: 12 },
	label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 15, marginLeft: 5 },
	input: {
		minHeight: 45,
		borderColor: colors.border,
		borderWidth: 0.5,
		borderRadius: 10,
		paddingVertical: 7,
		paddingHorizontal: 10,
		color: colors.ink,
		fontFamily: fonts.light,
		fontSize: 20,
		backgroundColor: colors.surface,
		boxShadow: "0px 0px 4px rgba(0, 0, 0, 0.14)",
	},
}));
