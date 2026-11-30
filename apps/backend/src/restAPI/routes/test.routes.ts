import { ExtendedError, UserRequestError } from "@/lib/errors";
import { HideAndSeekServer } from "@/lib/gamemodes/hideAndSeek/hideAndSeekServer";
import { Orchestrator } from "@/lib/orchestrator/orchestrator";
import { Router } from "express";
import { RouteHandler } from "../middleware/validation";

const testRouter: Router = Router();

testRouter.get(
	"/state",
	RouteHandler(null, () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		return server.state.current;
	}),
);

testRouter.get(
	"/draw1",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		try {
			return await server.cards.draw(1);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/draw3",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		try {
			return await server.cards.draw(3);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/commit1",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		const offered = server.state.current.offeredCards ?? [1];

		try {
			return await server.cards.commit([offered[0]]);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/commitAll",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		const offered = server.state.current.offeredCards ?? [];

		try {
			return await server.cards.commit(offered);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/commitNone",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		try {
			return await server.cards.commit([]);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/commitDuplicate",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		const offered = server.state.current.offeredCards ?? [1];

		try {
			return await server.cards.commit([offered[0], offered[0]]);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/commitMadeUp",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance["servers"].items[0]! as HideAndSeekServer;

		try {
			return await server.cards.commit([9999]);
		} catch (error) {
			return ExtendedError.extractUserRequestError(error);
		}
	}),
);

testRouter.get(
	"/askThermometer",
	RouteHandler(null, async () => {
		const server = Orchestrator.instance.getServer(13);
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
