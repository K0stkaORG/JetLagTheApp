import { hslToHex, type User } from "@jetlag/shared-types";
import { Slider } from "radix-ui";
import { useState, type PointerEvent } from "react";

type HueSaturation = { hue: number; saturation: number };

const hexToHsl = (hex: string) => {
	const digits = hex.slice(1);
	const full = digits.length === 3 ? [...digits].map((digit) => digit.repeat(2)).join("") : digits;
	const rgb = Number.parseInt(full, 16);
	const red = ((rgb >> 16) & 255) / 255;
	const green = ((rgb >> 8) & 255) / 255;
	const blue = (rgb & 255) / 255;
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const delta = max - min;
	const lightness = (max + min) / 2;
	if (delta === 0) return { hue: 0, saturation: 0, lightness: lightness * 100 };

	const sector =
		max === red ? (green - blue) / delta : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;

	return {
		hue: (sector * 60 + 360) % 360,
		saturation: (delta / (1 - Math.abs(2 * lightness - 1))) * 100,
		lightness: lightness * 100,
	};
};

const sliderClassName = "relative flex h-6 w-full touch-none items-center select-none data-disabled:opacity-50";
const trackClassName = "relative h-2 w-full rounded-full";
const thumbClassName =
	"block size-4 cursor-grab rounded-full border-2 border-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const clampBackground = (value: number) => Math.max(20, Math.min(39, value));
const clampForeground = (value: number) => Math.max(80, Math.min(89, value));
const clampUnit = (value: number) => Math.max(0, Math.min(1, value));

const UserColorPicker = ({
	colors,
	onChange,
	disabled,
}: {
	colors: User["colors"];
	onChange: (colors: User["colors"]) => void;
	disabled: boolean;
}) => {
	const [draft, setDraft] = useState<{
		colors: User["colors"];
		base: HueSaturation;
		background: number;
		foreground: number;
	}>();
	const stored = hexToHsl(colors.light);
	const { base, background, foreground } =
		draft?.colors.light === colors.light && draft.colors.dark === colors.dark
			? draft
			: {
					base: { hue: Math.round(stored.hue), saturation: Math.round(stored.saturation) },
					background: clampBackground(Math.round(stored.lightness)),
					foreground: clampForeground(Math.round(hexToHsl(colors.dark).lightness)),
				};

	const update = (color: HueSaturation, backgroundBrightness = background, foregroundBrightness = foreground) => {
		const nextColors = {
			light: hslToHex(color.hue, color.saturation, backgroundBrightness),
			dark: hslToHex(color.hue, color.saturation, foregroundBrightness),
		};
		setDraft({
			colors: nextColors,
			base: color,
			background: backgroundBrightness,
			foreground: foregroundBrightness,
		});
		onChange(nextColors);
	};

	const updateFromPointer = (event: PointerEvent<HTMLDivElement>) => {
		const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
		update({
			hue: Math.round(clampUnit((event.clientX - left) / width) * 360),
			saturation: Math.round(clampUnit(1 - (event.clientY - top) / height) * 100),
		});
	};
	const baseColor = hslToHex(base.hue, base.saturation, 50);

	return (
		<fieldset
			disabled={disabled}
			className="space-y-2">
			<legend className="mb-2 text-sm font-medium">Avatar colors</legend>
			<div
				className="focus-within:outline-primary relative aspect-square touch-none rounded-lg ring-1 ring-white/15 ring-inset focus-within:outline-2 focus-within:outline-offset-2"
				style={{
					background:
						"linear-gradient(to top, gray, transparent), linear-gradient(to right, red, yellow, lime, aqua, blue, magenta, red)",
				}}
				onPointerDown={(event) => {
					if (disabled || event.button !== 0 || !event.isPrimary) return;
					event.currentTarget.setPointerCapture(event.pointerId);
					updateFromPointer(event);
				}}
				onPointerMove={(event) => {
					if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) updateFromPointer(event);
				}}>
				<input
					type="range"
					aria-label="Hue"
					className="sr-only"
					max={360}
					value={base.hue}
					onChange={(event) => update({ ...base, hue: Number(event.target.value) })}
				/>
				<input
					type="range"
					aria-label="Saturation"
					className="sr-only"
					value={base.saturation}
					onChange={(event) => update({ ...base, saturation: Number(event.target.value) })}
				/>
				<span
					aria-hidden="true"
					className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm"
					style={{ left: `${base.hue / 3.6}%`, top: `${100 - base.saturation}%`, backgroundColor: baseColor }}
				/>
			</div>
			<div>
				<Slider.Root
					className={sliderClassName}
					disabled={disabled}
					minStepsBetweenThumbs={41}
					value={[background, foreground]}
					onValueChange={([backgroundBrightness, foregroundBrightness]) =>
						update(base, clampBackground(backgroundBrightness), clampForeground(foregroundBrightness))
					}>
					<Slider.Track
						className={trackClassName}
						style={{
							background: `linear-gradient(to right, black, ${baseColor}, white)`,
						}}
					/>
					<Slider.Thumb
						aria-label="Background brightness"
						className={thumbClassName}
						style={{ backgroundColor: colors.light }}
					/>
					<Slider.Thumb
						aria-label="Foreground brightness"
						className={thumbClassName}
						style={{ backgroundColor: colors.dark }}
					/>
				</Slider.Root>
			</div>
		</fieldset>
	);
};

export default UserColorPicker;
