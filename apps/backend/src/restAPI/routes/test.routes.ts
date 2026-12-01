import { ExtendedError, UserRequestError } from "@/lib/errors";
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

		return await server.cards.keepSync(pick);
	}),
);

testRouter.get(
	"/askThermometer",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance.getServer(16);
		if (!(server instanceof HideAndSeekServer)) throw new UserRequestError("Olomouc game server not found");

		try {
			return await server.schedule("AskThermometer", () =>
				server.questions.ask(1, {
					start: { type: "Point", coordinates: [17.266667, 49.59] },
					end: { type: "Point", coordinates: [17.268667, 49.59] },
				}),
			);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

export { testRouter };
