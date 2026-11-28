import { useTheme } from "@/hooks/use-theme";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
	createAnimatedComponent,
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
	withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const AnimatedPressable = createAnimatedComponent(Pressable);

const SHEET_SPRING = { damping: 26, stiffness: 300 };
const EXIT_DURATION = 200;
/** Off-screen travel distance; larger than any plausible sheet height. */
const OFF_SCREEN_Y = 420;

export type PickConfirmSheetResult = "confirm" | "cancel";

type PickConfirmSheetProps = {
	visible: boolean;
	title: string;
	message?: string;
	confirmLabel?: string;
	cancelLabel?: string;
	/** Background color of the confirm button (defaults to a confirm green). */
	accentColor?: string;
	/** Called once, after the sheet finished closing, with the pressed action. */
	onClosed: (result: PickConfirmSheetResult) => void;
};

/**
 * Bottom sheet for confirming map picks (hiding zone, hiding spot, GPS overrides):
 * slides up over a dimmed backdrop, animates back down, then reports the action.
 */
export function PickConfirmSheet({
	visible,
	title,
	message,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	accentColor = "#22c55e",
	onClosed,
}: PickConfirmSheetProps) {
	const theme = useTheme();
	const styles = useMemo(() => createStyles(theme), [theme]);
	const insets = useSafeAreaInsets();

	const [rendered, setRendered] = useState(visible);
	const renderedRef = useRef(rendered);
	const closingRef = useRef(false);
	const onClosedRef = useRef(onClosed);

	const translateY = useSharedValue(OFF_SCREEN_Y);
	const backdropOpacity = useSharedValue(0);

	// Keep the sheet mounted while visible; flipped during render (instead of in an
	// effect) so the change doesn't cascade through another render cycle
	if (visible && !rendered) {
		setRendered(true);
	}

	useEffect(() => {
		onClosedRef.current = onClosed;
	});

	const notifyClosed = useCallback((result: PickConfirmSheetResult) => {
		onClosedRef.current(result);
	}, []);

	const close = useCallback(
		(result: PickConfirmSheetResult) => {
			if (closingRef.current) return;
			closingRef.current = true;

			// Reanimated shared values are mutable by design; the immutability rule
			// cannot model them.
			// eslint-disable-next-line react-hooks/immutability
			translateY.value = withTiming(OFF_SCREEN_Y, { duration: EXIT_DURATION }, (finished) => {
				if (!finished) return;
				renderedRef.current = false;
				runOnJS(setRendered)(false);
				runOnJS(notifyClosed)(result);
			});
			// eslint-disable-next-line react-hooks/immutability
			backdropOpacity.value = withTiming(0, { duration: EXIT_DURATION });
		},
		[translateY, backdropOpacity, notifyClosed],
	);

	useEffect(() => {
		if (visible) {
			closingRef.current = false;
			renderedRef.current = true;
			// eslint-disable-next-line react-hooks/immutability
			translateY.value = withSpring(0, SHEET_SPRING);
			// eslint-disable-next-line react-hooks/immutability
			backdropOpacity.value = withTiming(1, { duration: EXIT_DURATION });
			return;
		}

		// Dismissed externally (state cleared without a button press)
		if (renderedRef.current && !closingRef.current) close("cancel");
	}, [visible, close, translateY, backdropOpacity]);

	const sheetStyle = useAnimatedStyle(() => ({
		transform: [{ translateY: translateY.value }],
	}));
	const backdropStyle = useAnimatedStyle(() => ({
		opacity: backdropOpacity.value,
	}));

	if (!rendered) return null;

	return (
		<View
			style={StyleSheet.absoluteFill}
			pointerEvents="box-none">
			<AnimatedPressable
				style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}
				onPress={() => close("cancel")}
			/>
			<Animated.View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }, sheetStyle]}>
				<View style={styles.grabber} />
				<Text style={styles.title}>{title}</Text>
				{message ? <Text style={styles.message}>{message}</Text> : null}
				<View style={styles.buttonRow}>
					<Pressable
						style={({ pressed }) => [styles.button, styles.cancelButton, pressed && styles.pressed]}
						onPress={() => close("cancel")}>
						<Text style={[styles.buttonText, { color: theme.text }]}>{cancelLabel}</Text>
					</Pressable>
					<Pressable
						style={({ pressed }) => [
							styles.button,
							{ backgroundColor: accentColor },
							pressed && styles.pressed,
						]}
						onPress={() => close("confirm")}>
						<Text style={[styles.buttonText, styles.confirmText]}>{confirmLabel}</Text>
					</Pressable>
				</View>
			</Animated.View>
		</View>
	);
}

const createStyles = (theme: ReturnType<typeof useTheme>) =>
	StyleSheet.create({
		backdrop: {
			backgroundColor: "rgba(0,0,0,0.45)",
		},
		sheet: {
			position: "absolute",
			left: 0,
			right: 0,
			bottom: 0,
			backgroundColor: theme.backgroundElement,
			borderTopWidth: StyleSheet.hairlineWidth,
			borderColor: theme.border,
			borderTopLeftRadius: 24,
			borderTopRightRadius: 24,
			paddingHorizontal: 20,
			paddingTop: 10,
			gap: 10,
			shadowColor: "#000",
			shadowOffset: { width: 0, height: -4 },
			shadowOpacity: 0.15,
			shadowRadius: 12,
			elevation: 16,
		},
		grabber: {
			alignSelf: "center",
			width: 36,
			height: 4,
			borderRadius: 2,
			backgroundColor: theme.backgroundSelected,
			marginBottom: 6,
		},
		title: {
			fontSize: 17,
			fontWeight: "700",
			color: theme.text,
		},
		message: {
			fontSize: 13,
			lineHeight: 18,
			color: theme.textSecondary,
		},
		buttonRow: {
			flexDirection: "row",
			gap: 10,
			marginTop: 6,
		},
		button: {
			flex: 1,
			height: 46,
			borderRadius: 14,
			alignItems: "center",
			justifyContent: "center",
		},
		cancelButton: {
			backgroundColor: theme.backgroundSelected,
		},
		pressed: {
			opacity: 0.7,
		},
		buttonText: {
			fontSize: 15,
			fontWeight: "600",
		},
		confirmText: {
			color: "#ffffff",
		},
	});
