import { AuthProvider, useAuth } from "@/context/AuthContext";
import { SocketProvider } from "@/context/SocketContext";
import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import { useEffect, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

function RootLayoutNav() {
	const { isLoading, serverUrl, token, isInGame } = useAuth();
	const segments = useSegments();
	const router = useRouter();
	const navigationState = useRootNavigationState();
	const wasInGameRef = useRef(false);

	useEffect(() => {
		if (isLoading || !navigationState?.key) return;

		const currentRoute = segments[0] || "index";

		if (!serverUrl) {
			if (currentRoute !== "server") router.replace("/server");
		} else if (!token) {
			if (currentRoute !== "login") router.replace("/login");
		} else if (isInGame) {
			// Redirect to the game screen when joining a game, but allow the
			// user to navigate back to the lobby while the game is running.
			if (currentRoute !== "game" && (currentRoute !== "lobby" || !wasInGameRef.current)) {
				router.replace("/game");
			}
		} else {
			if (currentRoute !== "lobby") router.replace("/lobby");
		}

		wasInGameRef.current = isInGame;
	}, [isLoading, serverUrl, token, isInGame, segments, navigationState?.key, router]);

	return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
	return (
		<AuthProvider>
			<SocketProvider>
				<GestureHandlerRootView style={{ flex: 1 }}>
					<RootLayoutNav />
				</GestureHandlerRootView>
			</SocketProvider>
		</AuthProvider>
	);
}
