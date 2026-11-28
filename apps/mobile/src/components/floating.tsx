import { useTheme } from "@/hooks/use-theme";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { createAnimatedComponent, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

const AnimatedPressable = createAnimatedComponent(Pressable);

// Timings, not springs — a spring overshoots past 1 on release, which reads as a wobble
const PRESS_IN = { duration: 110 };
const PRESS_OUT = { duration: 160 };

type FloatingPressableProps = Omit<PressableProps, "style"> & {
	style?: StyleProp<ViewStyle>;
	/** Scale applied while pressed; set to 1 to disable. */
	pressScale?: number;
};

/** Pressable for floating map controls: eases down while pressed instead of fading. */
export function FloatingPressable({ style, pressScale = 0.95, ...props }: FloatingPressableProps) {
	const scale = useSharedValue(1);
	const animatedStyle = useAnimatedStyle(() => ({
		transform: [{ scale: scale.value }],
	}));

	return (
		<AnimatedPressable
			{...props}
			style={[style, animatedStyle]}
			onPressIn={(event) => {
				// Reanimated shared values are mutable by design; the immutability
				// rule cannot model them.
				// eslint-disable-next-line react-hooks/immutability
				scale.value = withTiming(pressScale, PRESS_IN);
				props.onPressIn?.(event);
			}}
			onPressOut={(event) => {
				// eslint-disable-next-line react-hooks/immutability
				scale.value = withTiming(1, PRESS_OUT);
				props.onPressOut?.(event);
			}}
		/>
	);
}

export function withOpacity(hex: string, opacity: number): string {
	const r = parseInt(hex.slice(1, 3), 16);
	const g = parseInt(hex.slice(3, 5), 16);
	const b = parseInt(hex.slice(5, 7), 16);
	return `rgba(${r},${g},${b},${opacity})`;
}

/** Translucent surface + shadow recipe shared by floating pills, buttons and panels. */
export function floatingSurface(theme: ReturnType<typeof useTheme>): ViewStyle {
	return {
		backgroundColor: withOpacity(theme.backgroundElement, 0.92),
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.1,
		shadowRadius: 8,
		elevation: 4,
	};
}
