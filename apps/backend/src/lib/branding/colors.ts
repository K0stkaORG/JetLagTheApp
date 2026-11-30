import { User, hslToHex } from "@jetlag/shared-types";

export const getUserColors = (string: string): User["colors"] => {
	const normalizeHash = (hash: number, min: number, max: number): number => Math.floor((hash % (max - min)) + min);

	let hash = 0;

	for (let i = 0; i < string.length; i++) hash = string.charCodeAt(i) + ((hash << 5) - hash);
	hash = Math.abs(hash);

	const h = normalizeHash(hash, 0, 360);
	const s = normalizeHash(hash, 50, 90);

	return {
		light: hslToHex(h, s, normalizeHash(hash, 20, 40)),
		dark: hslToHex(h, s, normalizeHash(hash, 80, 90)),
	};
};
