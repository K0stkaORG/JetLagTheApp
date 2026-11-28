import { HandCardFace } from "@/components/HandCardFace";
import { CARD_FACE } from "@/lib/cards";
import type { Card } from "@jetlag/shared-types";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

const SPRING = { damping: 20, stiffness: 260 };
/** Finger chase while dragging: the card trails the finger elastically (Balatro's inertial follow). */
const DRAG_FOLLOW = { damping: 26, stiffness: 480 };
/** Release settle: springs back to the slot with a little overshoot. */
const DRAG_SETTLE = { damping: 20, stiffness: 300 };
/** Smoothing of the velocity tilt. */
const TILT_SPRING = { damping: 22, stiffness: 300 };
const DRAG_ACTIVATION = 12;
const SWAP_STEP_FRACTION = 0.9;
/** Vertical lift of a selected card (Balatro-style pick). */
const SELECTED_LIFT = 18;
/** Drag tilt: deg per px/s of horizontal drag velocity, clamped to ±MAX_TILT_DEG. */
const TILT_PER_VELOCITY = 1 / 130;
const MAX_TILT_DEG = 12;

export type CardSlot = { x: number; y: number; rot: number };

type HandCardProps = {
	card: Card;
	id: number;
	slot: CardSlot;
	/** Slot index within the hand (for reorder math). */
	index: number;
	count: number;
	/** Horizontal distance between neighbouring slots. */
	step: number;
	z: number;
	dragging: boolean;
	dimmed: boolean;
	/** Lifted pick state (cards offered by the server). */
	selected?: boolean;
	/** Whether horizontal drag-to-reorder is enabled (disabled while picking). */
	reorderable?: boolean;
	onSwap: (id: number, targetIndex: number) => void;
	onTap: (id: number) => void;
	onLongPress: (id: number) => void;
	onDraggingChange: (id: number, dragging: boolean) => void;
};

/**
 * One card in the shelf fan: springs to its slot, chases the finger with an
 * elastic Balatro-style drag (tilting into the motion) to reorder — neighbours
 * are shifted by the parent on swap — lifts when selected and shows details
 * on long press.
 */
export function HandCard({
	card,
	id,
	slot,
	index,
	count,
	step,
	z,
	dragging,
	dimmed,
	selected = false,
	reorderable = true,
	onSwap,
	onTap,
	onLongPress,
	onDraggingChange,
}: HandCardProps) {
	const baseX = useSharedValue(slot.x);
	const baseY = useSharedValue(slot.y);
	const baseRot = useSharedValue(slot.rot);
	const dragX = useSharedValue(0);
	const dragY = useSharedValue(0);
	const tilt = useSharedValue(0);
	const scale = useSharedValue(1);
	const lift = useSharedValue(0);
	const zSV = useSharedValue(z);
	const lastTarget = useSharedValue(index);

	// Spring to the new slot whenever the shelf order changes
	useEffect(() => {
		baseX.value = withSpring(slot.x, SPRING);
		baseY.value = withSpring(slot.y, SPRING);
		baseRot.value = withSpring(slot.rot, SPRING);
	}, [slot.x, slot.y, slot.rot, baseX, baseY, baseRot]);

	useEffect(() => {
		zSV.value = withTiming(z, { duration: 120 });
	}, [z, zSV]);

	useEffect(() => {
		scale.value = withSpring(dragging ? 1.14 : dimmed ? 0.94 : selected ? 1.05 : 1, SPRING);
	}, [dragging, dimmed, selected, scale]);

	useEffect(() => {
		lift.value = withSpring(selected ? -SELECTED_LIFT : 0, SPRING);
	}, [selected, lift]);

	const swapToSlot = (targetIndex: number) => onSwap(id, targetIndex);
	const setDragging = (value: boolean) => onDraggingChange(id, value);
	const tapCard = () => onTap(id);
	const longPressCard = () => onLongPress(id);

	const pan = Gesture.Pan()
		.enabled(reorderable)
		.activeOffsetX([-DRAG_ACTIVATION, DRAG_ACTIVATION])
		.failOffsetY([-24, 24])
		.onStart(() => {
			lastTarget.value = index;
			runOnJS(setDragging)(true);
		})
		.onUpdate((event) => {
			// The card chases the finger through a spring instead of sticking to
			// it (Balatro's inertial follow) and tilts into the direction of travel.
			dragX.value = withSpring(event.translationX, DRAG_FOLLOW);
			dragY.value = withSpring(event.translationY, DRAG_FOLLOW);
			tilt.value = withSpring(
				Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, event.velocityX * TILT_PER_VELOCITY)),
				TILT_SPRING,
			);

			const target = Math.max(
				0,
				Math.min(count - 1, index + Math.round(event.translationX / (step * SWAP_STEP_FRACTION))),
			);
			if (target !== lastTarget.value) {
				lastTarget.value = target;
				runOnJS(swapToSlot)(target);
			}
		})
		.onEnd(() => {
			dragX.value = withSpring(0, DRAG_SETTLE);
			dragY.value = withSpring(0, DRAG_SETTLE);
			tilt.value = withSpring(0, DRAG_SETTLE);
			runOnJS(setDragging)(false);
		})
		.onFinalize(() => {
			dragX.value = withSpring(0, DRAG_SETTLE);
			dragY.value = withSpring(0, DRAG_SETTLE);
			tilt.value = withSpring(0, DRAG_SETTLE);
		});

	const longPress = Gesture.LongPress()
		.minDuration(350)
		.onStart(() => {
			runOnJS(longPressCard)();
		});

	const tap = Gesture.Tap().onEnd(() => {
		runOnJS(tapCard)();
	});

	const gesture = Gesture.Exclusive(pan, longPress, tap);

	const animatedStyle = useAnimatedStyle(() => ({
		transform: [
			{ translateX: baseX.value + dragX.value - CARD_FACE.width / 2 },
			{ translateY: baseY.value + lift.value + dragY.value },
			{ rotateZ: `${baseRot.value + tilt.value}deg` },
			{ scale: scale.value },
		],
		zIndex: zSV.value,
	}));

	return (
		<GestureDetector gesture={gesture}>
			<Animated.View style={[selected ? styles.cardSelected : styles.card, animatedStyle]}>
				<HandCardFace card={card} />
			</Animated.View>
		</GestureDetector>
	);
}

const styles = StyleSheet.create({
	card: {
		position: "absolute",
		left: "50%",
		bottom: 0,
		width: CARD_FACE.width,
		height: CARD_FACE.height,
		borderRadius: 10,
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 6,
		elevation: 6,
	},
	cardSelected: {
		position: "absolute",
		left: "50%",
		bottom: 0,
		width: CARD_FACE.width,
		height: CARD_FACE.height,
		borderRadius: 10,
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 10 },
		shadowOpacity: 0.35,
		shadowRadius: 12,
		elevation: 12,
	},
});
