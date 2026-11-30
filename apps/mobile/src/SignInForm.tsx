import { Image } from "expo-image";
import type { ReactNode, Ref } from "react";
import { StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from "react-native";
import { colors, fonts, logo, underline } from "./Design";

export function FormCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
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

export function FormField({ label, ...props }: TextInputProps & { label: string; ref?: Ref<TextInput> }) {
	return (
		<View>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				{...props}
				accessibilityLabel={label}
				placeholderTextColor="#767676"
				style={styles.input}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	card: { width: "100%", maxWidth: 348, paddingTop: 116 },
	backing: { position: "absolute", top: 0, alignSelf: "center" },
	logo: { position: "absolute", top: 6, alignSelf: "center", width: 131, height: 131 },
	paper: { backgroundColor: "white", borderRadius: 21, padding: 20, paddingTop: 23, gap: 29 },
	intro: { gap: 2 },
	heading: { color: colors.ink, fontFamily: fonts.bold, fontSize: 32 },
	underline: { width: 61.502, height: 3, marginTop: -5, marginLeft: 2 },
	subtitle: { color: "#656565", fontFamily: fonts.light, fontSize: 21 },
	form: { gap: 12 },
	label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 15, marginLeft: 5 },
	input: {
		minHeight: 45,
		borderColor: "#c4c4c4",
		borderWidth: 0.5,
		borderRadius: 10,
		paddingVertical: 7,
		paddingHorizontal: 10,
		color: colors.ink,
		fontFamily: fonts.light,
		fontSize: 20,
		backgroundColor: "white",
		boxShadow: "0px 0px 4px rgba(0, 0, 0, 0.14)",
	},
});
