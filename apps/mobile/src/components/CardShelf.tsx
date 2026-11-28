import { HandCard, type CardSlot } from "@/components/HandCard";
import { HandCardFace } from "@/components/HandCardFace";
import { useTheme } from "@/hooks/use-theme";
import { CARD_ENLARGE_SCALE, CARD_FACE } from "@/lib/cards";
import type { Card } from "@jetlag/shared-types";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	createAnimatedComponent,
	runOnJS,
	useAnimatedStyle,
	useSharedValue,
	withSpring,
	withTiming,
} from "react-native-reanimated";

const AnimatedPressable = createAnimatedComponent(Pressable);

const EMPTY_POOL: Map<number, Card> = new Map();

const TAB_WIDTH = 30;
const TAB_HEIGHT = 64;
/** How far the shelf extends from the right edge when open. */
const SHELF_MAX_W = 380;
/** How deep the card bottoms tuck behind the shelf bar so they sit ON the shelf. */
const CARD_TUCK = 14;
/** Vertical rise of the fan arc per index² (edges stand higher than the middle). */
const FAN_ARC = 1.2;
const FAN_SPREAD_DEG = 6;
const SHELF_SPRING = { damping: 24, stiffness: 240 };
const PENDING_COLOR = "#22c55e";

/** Fan slot for a card at `index` standing on a shelf: edges rise, cards tilt outward. */
function slotFor(index: number, count: number, step: number): CardSlot {
	const centerOffset = index - (count - 1) / 2;
	return {
		x: centerOffset * step,
		y: -centerOffset * centerOffset * FAN_ARC,
		rot: centerOffset * FAN_SPREAD_DEG,
	};
}

type CardShelfProps = {
	/** Dataset card pool (id → card definition); null when no dataset is loaded. */
	cardPool: Map<number, Card> | null;
	/** Card ids currently in the hider's hand, in server draw order. */
	hand: number[];
	/** Card ids the server is currently offering (null = no pending offer). */
	offered: number[] | null;
	/** Confirmed pick; sends the selection to the server to commit into the hand. */
	onConfirmPick: (cardIds: number[]) => void;
	visible: boolean;
};

/**
 * Bottom-right card shelf: a slim pull-out bar at ¼ screen height with the
 * hand floating above it as a Balatro-style fan. When the server offers
 * cards, the shelf pops open in pick mode — tap to (de)select, hold to
 * inspect, confirm to store the picked cards in the shelf.
 */
export function CardShelf({ cardPool: pool, hand, offered, onConfirmPick, visible }: CardShelfProps) {
	const theme = useTheme();
	const { width: screenW, height: screenH } = useWindowDimensions();
	const styles = useMemo(() => createStyles(theme), [theme]);
	const cardPool = pool ?? EMPTY_POOL;

	const [open, setOpen] = useState(false);
	const [order, setOrder] = useState<number[]>([]);
	const [selection, setSelection] = useState<Set<number>>(new Set());
	const [submitting, setSubmitting] = useState(false);
	const [draggingId, setDraggingId] = useState<number | null>(null);
	const [enlargedId, setEnlargedId] = useState<number | null>(null);

	const picking = offered != null;
	const shelfW = Math.min(screenW * 0.8, SHELF_MAX_W);
	const shelfTop = Math.round(screenH * 0.75 - TAB_HEIGHT / 2);
	const fanW = shelfW - 32;
	const fanH = CARD_FACE.height + 56;

	/** Cards displayed in the fan right now: the offer while picking, else the hand. */
	const displayIds = picking ? offered : order;
	const count = displayIds.length;
	const step = count > 1 ? Math.min(CARD_FACE.width * 0.62, (fanW - CARD_FACE.width) / (count - 1)) : 0;

	// Merge server hand updates into the local display order: keep the current
	// order for cards still held, append new draws, drop played/discarded ones.
	// Adjusted during render (comparing against the previously seen hand) instead
	// of in an effect to avoid a cascading effect-driven update.
	const [prevHand, setPrevHand] = useState(hand);
	if (prevHand !== hand) {
		setPrevHand(hand);
		setOrder((prev) => {
			const handSet = new Set(hand);
			const kept = prev.filter((id) => handSet.has(id));
			const keptSet = new Set(kept);
			return [...kept, ...hand.filter((id) => !keptSet.has(id))];
		});
	}

	// A new (or cleared) offer pops the shelf open in pick mode and resets the
	// selection; dismissing the shelf keeps the selection until the offer changes.
	const offeredKey = offered ? offered.join(",") : null;
	const [prevOfferedKey, setPrevOfferedKey] = useState<string | null>(offeredKey);
	if (prevOfferedKey !== offeredKey) {
		setPrevOfferedKey(offeredKey);
		setSelection(new Set());
		setSubmitting(false);
		if (offeredKey !== null) setOpen(true);
	}

	// Any open inspection whose card is no longer displayed is closed by derivation
	const effectiveEnlargedId = enlargedId != null && displayIds.includes(enlargedId) ? enlargedId : null;

	const shelfTX = useSharedValue(shelfW);

	useEffect(() => {
		shelfTX.value = withSpring(open ? 0 : shelfW, SHELF_SPRING);
	}, [open, shelfW, shelfTX]);

	const shelfStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: shelfTX.value }],
	}));

	const handleTapCard = useCallback(
		(id: number) => {
			if (!picking) return; // tap is reserved for a future play action
			setSelection((prev) => {
				const next = new Set(prev);
				if (next.has(id)) next.delete(id);
				else next.add(id);
				return next;
			});
		},
		[picking],
	);
	const handleLongPressCard = useCallback((id: number) => setEnlargedId(id), []);
	const handleDraggingChange = useCallback((id: number, dragging: boolean) => {
		setDraggingId((current) => (dragging ? id : current === id ? null : current));
	}, []);
	const handleSwap = useCallback((id: number, targetIndex: number) => {
		setOrder((prev) => {
			const from = prev.indexOf(id);
			if (from === -1 || from === targetIndex) return prev;
			const next = [...prev];
			next.splice(from, 1);
			next.splice(targetIndex, 0, id);
			return next;
		});
	}, []);

	const handleConfirm = useCallback(() => {
		if (selection.size === 0 || submitting) return;
		setSubmitting(true);
		onConfirmPick([...selection]);
	}, [selection, submitting, onConfirmPick]);

	/** Absolute (screen) center of a card's fan slot, for the inspect animation. */
	const slotScreenCenter = (id: number) => {
		const index = displayIds.indexOf(id);
		const slot = slotFor(index, count, step);
		return {
			x: screenW - 16 - fanW / 2 + slot.x,
			y: shelfTop + CARD_TUCK - CARD_FACE.height / 2 + slot.y,
		};
	};

	if (!visible) return null;

	const enlargedCard = effectiveEnlargedId != null ? (cardPool.get(effectiveEnlargedId) ?? null) : null;

	return (
		<View
			style={StyleSheet.absoluteFill}
			pointerEvents="box-none">
			{/* Sliding group: shelf bar + handle attached to its left edge */}
			<Animated.View
				style={[styles.slideGroup, { width: shelfW, top: shelfTop }, shelfStyle]}
				pointerEvents="box-none">
				{/* Cards floating above the shelf; rendered first so the bar covers their base */}
				<View
					style={[styles.fanArea, { right: 16, width: fanW, height: fanH }]}
					pointerEvents="box-none">
					{!picking && count === 0 && (
						<View style={styles.emptyFan}>
							<SymbolView
								name={{ ios: "rectangle.stack", android: "style", web: "style" }}
								size={28}
								tintColor={theme.textSecondary}
							/>
							<Text style={styles.emptyText}>No cards yet — cards are dealt during the game.</Text>
						</View>
					)}
					{displayIds.map((id, index) => {
						const card = cardPool.get(id);
						if (!card) return null;
						return (
							<HandCard
								key={id}
								id={id}
								card={card}
								slot={slotFor(index, count, step)}
								index={index}
								count={count}
								step={step}
								z={draggingId === id ? 1000 : 10 + index}
								dragging={draggingId === id}
								dimmed={effectiveEnlargedId != null && effectiveEnlargedId !== id}
								selected={picking && selection.has(id)}
								reorderable={!picking}
								onSwap={handleSwap}
								onTap={handleTapCard}
								onLongPress={handleLongPressCard}
								onDraggingChange={handleDraggingChange}
							/>
						);
					})}
				</View>

				{/* The shelf bar itself */}
				<View style={[styles.shelfBar, { width: shelfW }]}>
					{!picking && count > 0 && <Text style={styles.shelfHint}>Hold to inspect · drag to reorder</Text>}
				</View>

				{picking && (
					<View
						style={styles.confirmRow}
						pointerEvents="box-none">
						<Pressable
							style={[styles.confirmPill, selection.size === 0 && styles.confirmPillDisabled]}
							disabled={selection.size === 0 || submitting}
							onPress={handleConfirm}
							accessibilityLabel="Confirm card pick">
							<Text style={styles.confirmText}>
								{submitting ? "Picking…" : selection.size > 0 ? `Pick ${selection.size}` : "Pick cards"}
							</Text>
						</Pressable>
					</View>
				)}

				<Pressable
					style={styles.tab}
					onPress={() => setOpen((current) => !current)}
					accessibilityLabel="Toggle card shelf">
					<SymbolView
						name={{ ios: "rectangle.stack.fill", android: "style", web: "style" }}
						size={18}
						tintColor={theme.text}
					/>
					<Text style={styles.tabCount}>{order.length}</Text>
					{picking && (
						<View style={styles.pendingBadge}>
							<Text style={styles.pendingBadgeText}>{offered.length}</Text>
						</View>
					)}
				</Pressable>
			</Animated.View>

			{/* Enlarged 3D inspect overlay */}
			{enlargedCard && effectiveEnlargedId != null && (
				<EnlargedCard
					key={effectiveEnlargedId}
					card={enlargedCard}
					from={slotScreenCenter(effectiveEnlargedId)}
					onClose={() => setEnlargedId(null)}
				/>
			)}
		</View>
	);
}

type EnlargedCardProps = {
	card: Card;
	/** Absolute screen center of the fan slot the card flies in from. */
	from: { x: number; y: number };
	onClose: () => void;
};

/** The held card, animated from its shelf slot to the screen center with a Balatro-style 3D tilt. */
function EnlargedCard({ card, from, onClose }: EnlargedCardProps) {
	const { width: screenW, height: screenH } = useWindowDimensions();
	const largeW = CARD_FACE.width * CARD_ENLARGE_SCALE;
	const largeH = CARD_FACE.height * CARD_ENLARGE_SCALE;

	const close = useCallback(() => onClose(), [onClose]);

	const tx = useSharedValue(from.x - screenW / 2);
	const ty = useSharedValue(from.y - screenH / 2);
	const scale = useSharedValue(1 / CARD_ENLARGE_SCALE);
	const rotX = useSharedValue(0);
	const rotY = useSharedValue(0);
	const closing = useSharedValue(false);

	useEffect(() => {
		tx.value = withSpring(0, SHELF_SPRING);
		ty.value = withSpring(0, SHELF_SPRING);
		scale.value = withSpring(1, SHELF_SPRING);
	}, [tx, ty, scale]);

	const startClosing = () => {
		if (closing.value) return;
		closing.value = true;
		// Reanimated shared values are mutable by design; the immutability rule
		// cannot model them.
		// eslint-disable-next-line react-hooks/immutability
		tx.value = withTiming(from.x - screenW / 2, { duration: 220 });
		// eslint-disable-next-line react-hooks/immutability
		ty.value = withTiming(from.y - screenH / 2, { duration: 220 });
		// eslint-disable-next-line react-hooks/immutability
		scale.value = withTiming(1 / CARD_ENLARGE_SCALE, { duration: 220 }, (finished) => {
			if (finished) runOnJS(close)();
		});
	};

	const settle = () => {
		rotX.value = withSpring(0, SHELF_SPRING);
		rotY.value = withSpring(0, SHELF_SPRING);
	};

	const tilt = Gesture.Pan()
		.minDistance(1)
		.maxPointers(1)
		.onUpdate((event) => {
			rotY.value = Math.max(-16, Math.min(16, event.translationX / 5));
			rotX.value = Math.max(-16, Math.min(16, -event.translationY / 5));
		})
		.onEnd((event) => {
			settle();
			if (Math.hypot(event.translationX, event.translationY) < 8) runOnJS(startClosing)();
		})
		.onFinalize(() => {
			settle();
		});

	const backdropStyle = useAnimatedStyle(() => ({ opacity: closing.value ? 0 : 1 }));
	const cardStyle = useAnimatedStyle(() => ({
		transform: [
			{ perspective: 700 },
			{ rotateX: `${rotX.value}deg` },
			{ rotateY: `${rotY.value}deg` },
			{ translateX: tx.value },
			{ translateY: ty.value },
			{ scale: scale.value },
		],
	}));

	return (
		<>
			<AnimatedPressable
				style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)" }, backdropStyle]}
				onPress={startClosing}
			/>
			<GestureDetector gesture={tilt}>
				<Animated.View
					style={[
						{
							position: "absolute",
							left: screenW / 2 - largeW / 2,
							top: screenH / 2 - largeH / 2,
							width: largeW,
							height: largeH,
						},
						cardStyle,
					]}>
					<HandCardFace
						card={card}
						large
					/>
				</Animated.View>
			</GestureDetector>
		</>
	);
}

const createStyles = (theme: ReturnType<typeof useTheme>) =>
	StyleSheet.create({
		slideGroup: {
			position: "absolute",
			right: 0,
			height: TAB_HEIGHT,
		},
		tab: {
			position: "absolute",
			left: -TAB_WIDTH,
			top: 0,
			width: TAB_WIDTH,
			height: TAB_HEIGHT,
			borderTopLeftRadius: 12,
			borderBottomLeftRadius: 12,
			backgroundColor: theme.backgroundElement,
			borderWidth: 1,
			borderRightWidth: 0,
			borderColor: theme.border,
			alignItems: "center",
			justifyContent: "center",
			gap: 4,
			shadowColor: "#000",
			shadowOffset: { width: -2, height: 0 },
			shadowOpacity: 0.15,
			shadowRadius: 6,
			elevation: 8,
		},
		tabCount: {
			fontSize: 13,
			fontWeight: "700",
			color: theme.text,
			fontVariant: ["tabular-nums"],
		},
		pendingBadge: {
			position: "absolute",
			top: -8,
			right: -8,
			minWidth: 20,
			height: 20,
			paddingHorizontal: 5,
			borderRadius: 10,
			backgroundColor: PENDING_COLOR,
			alignItems: "center",
			justifyContent: "center",
			borderWidth: 2,
			borderColor: theme.backgroundElement,
		},
		pendingBadgeText: {
			fontSize: 11,
			fontWeight: "800",
			color: "#fff",
			fontVariant: ["tabular-nums"],
		},
		fanArea: {
			position: "absolute",
			bottom: TAB_HEIGHT - CARD_TUCK,
			alignItems: "center",
			justifyContent: "flex-end",
		},
		emptyFan: {
			position: "absolute",
			bottom: 12,
			width: "100%",
			alignItems: "center",
			gap: 8,
		},
		emptyText: {
			fontSize: 13,
			color: theme.textSecondary,
			textAlign: "center",
			fontStyle: "italic",
		},
		shelfBar: {
			position: "absolute",
			bottom: 0,
			right: 0,
			height: TAB_HEIGHT,
			backgroundColor: theme.backgroundElement,
			borderTopWidth: 1,
			borderBottomWidth: 0,
			borderLeftWidth: 1,
			borderRightWidth: 0,
			borderTopLeftRadius: 16,
			borderBottomLeftRadius: 16,
			borderColor: theme.border,
			alignItems: "center",
			justifyContent: "center",
			shadowColor: "#000",
			shadowOffset: { width: -4, height: 0 },
			shadowOpacity: 0.2,
			shadowRadius: 12,
			elevation: 10,
		},
		shelfHint: {
			fontSize: 12,
			color: theme.textSecondary,
		},
		confirmRow: {
			position: "absolute",
			left: 0,
			right: 0,
			bottom: (TAB_HEIGHT - 40) / 2,
			alignItems: "center",
			zIndex: 3,
		},
		confirmPill: {
			elevation: 12,
			backgroundColor: PENDING_COLOR,
			paddingHorizontal: 20,
			height: 40,
			borderRadius: 20,
			alignItems: "center",
			justifyContent: "center",
			shadowColor: "#000",
			shadowOffset: { width: 0, height: 4 },
			shadowOpacity: 0.3,
			shadowRadius: 8,
		},
		confirmPillDisabled: {
			opacity: 0.45,
		},
		confirmText: {
			fontSize: 15,
			fontWeight: "800",
			color: "#fff",
		},
	});
