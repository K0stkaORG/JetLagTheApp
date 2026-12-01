import { HideAndSeekServer } from "@/lib/gamemodes/hideAndSeek/hideAndSeekServer";
import { Orchestrator } from "@/lib/orchestrator/orchestrator";
import { shuffle } from "@jetlag/shared-types";
import { Router } from "express";
import { RouteHandler } from "../middleware/validation";

const testRouter: Router = Router();

testRouter.get(
	"/draw1keep1",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		return await server.cards.offer({ draw: 1, keep: 1 });
	}),
);

testRouter.get(
	"/draw3keep1",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		return await server.cards.offer({ draw: 3, keep: 1 });
	}),
);

testRouter.get(
	"/draw3keep2",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		return await server.cards.offer({ draw: 3, keep: 2 });
	}),
);

testRouter.get(
	"/draw3keep3",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		return await server.cards.offer({ draw: 3, keep: 3 });
	}),
);

testRouter.get(
	"/keep",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		const offer = server.state.current.offeredCards;

		if (!offer) return null;

		const pick = shuffle(offer.ids).slice(0, offer.keep);

		return await server.cards.keep(pick);
	}),
);

export { testRouter };
