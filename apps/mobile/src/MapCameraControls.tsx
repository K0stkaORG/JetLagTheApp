import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Path } from "react-native-svg";

export type AreaTarget = "game" | "possible";
export type CameraTarget = AreaTarget | "location";
const size = 48;
const targets = {
	game: { label: "Game area", path: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16" },
	possible: {
		label: "Possible hiding area",
		path: "M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13z M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
	},
	location: {
		label: "My location",
		path: "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
	},
};

function Icon({ path, active = false, bearing = 0 }: { path: string; active?: boolean; bearing?: number }) {
	return (
		<View
			pointerEvents="none"
			style={{ transform: [{ rotate: `${-bearing}deg` }] }}>
			<Svg
				width={23}
				height={23}
				viewBox="0 0 24 24">
				<Path
					d={path}
					fill="none"
					stroke={active ? "white" : "#26324b"}
					strokeWidth={1.8}
					strokeLinejoin="round"
				/>
			</Svg>
		</View>
	);
}

export default function MapCameraControls({
	areas,
	primaryTarget,
	bottom,
	right,
	bearing,
	onNorth,
	onTap,
	onSelect,
}: {
	areas: AreaTarget[];
	primaryTarget: "possible" | "location";
	bottom: number;
	right: number;
	bearing: number;
	onNorth: () => void;
	onTap: () => void;
	onSelect: (target: CameraTarget) => void;
}) {
	const [width, setWidth] = useState(0);
	const [highlight, setHighlight] = useState<CameraTarget>();
	const choices: CameraTarget[] = [...areas, "location"];
	const fullWidth = size * choices.length;
	const gesture = useRef<{
		x: number;
		y: number;
		right: number;
		top: number;
		dragging: boolean;
		held: boolean;
		wasOpen: boolean;
		visible: number;
	}>(null);
	const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
	const expansionFrame = useRef<number>(undefined);
	useEffect(
		() => () => {
			clearTimeout(hold.current);
			if (expansionFrame.current !== undefined) cancelAnimationFrame(expansionFrame.current);
		},
		[],
	);

	function close() {
		clearTimeout(hold.current);
		gesture.current = null;
		if (expansionFrame.current !== undefined) cancelAnimationFrame(expansionFrame.current);
		setWidth(0);
		setHighlight(undefined);
	}

	function select(target: CameraTarget) {
		close();
		onSelect(target);
	}

	function start(event: GestureResponderEvent) {
		if (expansionFrame.current !== undefined) cancelAnimationFrame(expansionFrame.current);
		const { pageX, pageY, locationX, locationY } = event.nativeEvent;
		const touch = {
			x: pageX,
			y: pageY,
			right: pageX - locationX + size,
			top: pageY - locationY,
			dragging: false,
			held: false,
			wasOpen: width > size,
			visible: Math.max(size, width),
		};
		gesture.current = touch;
		hold.current = setTimeout(() => {
			touch.held = true;
			const initialWidth = touch.visible;
			let startedAt: number | undefined;
			const expand = (timestamp: number) => {
				startedAt ??= timestamp;
				const progress = Math.min(1, (timestamp - startedAt) / 160);
				touch.visible = initialWidth + (fullWidth - initialWidth) * (1 - (1 - progress) ** 3);
				setWidth(touch.visible);
				expansionFrame.current = progress < 1 ? requestAnimationFrame(expand) : undefined;
			};
			expansionFrame.current = requestAnimationFrame(expand);
		}, 260);
	}

	function track(event: GestureResponderEvent, released: boolean) {
		const touch = gesture.current;
		if (!touch) return;
		const { pageX, pageY } = event.nativeEvent;
		const left = touch.x - pageX;
		const vertical = Math.abs(touch.y - pageY);
		if (left >= 7 && left >= vertical) touch.dragging = true;

		if (touch.dragging) {
			clearTimeout(hold.current);
			if (!released && !touch.held) touch.visible = Math.min(fullWidth, size + Math.max(0, left) * 1.7);
			const visible = Math.min(fullWidth, touch.visible);
			const fromRight = touch.right - pageX;
			const radius = size / 2;
			const cap = Math.max(radius - fromRight, fromRight - visible + radius, 0);
			const inside = Math.hypot(cap, pageY - touch.top - radius) < radius;
			const target = inside ? choices[choices.length - Math.ceil(fromRight / size)] : undefined;
			if (released) {
				if (target) select(target);
				else close();
			} else {
				setWidth(visible);
				setHighlight(target);
			}
		} else if (released) {
			clearTimeout(hold.current);
			gesture.current = null;
			if (!touch.held || Math.hypot(left, vertical) >= 10) {
				close();
				if (!touch.held && Math.hypot(left, vertical) < 10) {
					if (touch.wasOpen) onSelect("location");
					else onTap();
				}
			}
		} else if (!touch.held && Math.hypot(left, vertical) >= 10) {
			clearTimeout(hold.current);
		}
	}

	const displayedTarget = width > 0 ? "location" : primaryTarget;
	const activate = width > 0 ? () => select("location") : onTap;
	const actions = choices.map((target) => ({ name: target, label: targets[target].label }));
	return (
		<View
			pointerEvents="box-none"
			style={[styles.controls, { bottom, right }]}>
			<Pressable
				accessibilityRole="button"
				accessibilityLabel="Reset map to north"
				style={styles.button}
				onPress={onNorth}>
				<Icon
					bearing={bearing}
					path="M12 2l6 18-6-4-6 4z M12 2v14"
				/>
			</Pressable>
			<View style={{ height: size }}>
				<View style={[styles.pill, { width: Math.max(size, Math.min(width, fullWidth)) }]}>
					<View style={styles.row}>
						{width > 0 &&
							areas.map((target) => (
								<Pressable
									key={target}
									accessibilityRole="button"
									accessibilityLabel={targets[target].label}
									style={[styles.target, highlight === target && styles.active]}
									onPress={() => select(target)}>
									<Icon
										path={targets[target].path}
										active={highlight === target}
									/>
								</Pressable>
							))}
						<View style={[styles.target, highlight === "location" && styles.active]}>
							<Icon
								path={targets[displayedTarget].path}
								active={highlight === "location"}
							/>
						</View>
					</View>
				</View>
				<View
					style={styles.handle}
					accessible
					accessibilityRole="button"
					accessibilityLabel={`Center on ${targets[displayedTarget].label.toLowerCase()}`}
					accessibilityState={{ expanded: width === fullWidth }}
					accessibilityHint="Hold to show camera targets."
					accessibilityActions={[{ name: "activate" }, ...actions]}
					onAccessibilityTap={activate}
					onAccessibilityAction={({ nativeEvent: { actionName } }) => {
						if (actionName === "activate") activate();
						else {
							const target = choices.find((choice) => choice === actionName);
							if (target) select(target);
						}
					}}
					onStartShouldSetResponder={() => true}
					onResponderGrant={start}
					onResponderMove={(event) => track(event, false)}
					onResponderRelease={(event) => track(event, true)}
					onResponderTerminate={close}
				/>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	controls: { position: "absolute", alignItems: "flex-end", gap: 8 },
	button: {
		width: size,
		height: size,
		borderRadius: size / 2,
		backgroundColor: "white",
		alignItems: "center",
		justifyContent: "center",
	},
	pill: { height: size, backgroundColor: "white", borderRadius: size / 2, overflow: "hidden" },
	row: { position: "absolute", right: 0, flexDirection: "row" },
	target: { width: size, height: size, alignItems: "center", justifyContent: "center" },
	active: { backgroundColor: "#624be3" },
	handle: { position: "absolute", right: 0, width: size, height: size },
});
