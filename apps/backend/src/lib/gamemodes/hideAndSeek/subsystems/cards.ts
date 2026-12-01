import { UserRequestError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { CardId, CostCards, pluralize, shuffle } from "@jetlag/shared-types";
import { HideAndSeekServer } from "../hideAndSeekServer";

export class CardsHandler {
	public constructor(private readonly server: HideAndSeekServer) {}

	public offerSync({ draw, keep }: CostCards) {
		if (!this.server.timeline.running)
			throw new UserRequestError(`Cannot draw cards while the game is not running.`);

		if (draw <= 0) throw new UserRequestError(`Number of cards to draw must be greater than 0`);

		if (keep <= 0) throw new UserRequestError(`Number of cards to keep must be greater than or equal to 0`);

		if (keep > draw)
			throw new UserRequestError(
				`Number of cards to keep must be less than or equal to the number of cards to draw`,
			);

		if (draw > this.server.dataset.cards.ids.length)
			throw new UserRequestError(
				`Cannot draw ${draw} cards. The deck only has ${this.server.dataset.cards.count} cards.`,
			);

		if (this.server.state.current.offeredCards)
			this.server.state.set((state) => {
				state.cardOffersQueue.push({ draw, keep });
			});
		else this.handleOfferSync({ draw, keep });
	}

	public async offer({ draw, keep }: CostCards): Promise<void> {
		await this.server.schedule("CardsHandler.Offer", async () => {
			this.offerSync({ draw, keep });

			await this.server.state.commit();
		});
	}

	private handleOfferSync({ draw, keep }: CostCards) {
		if (draw > this.server.state.current.drawDeck.length) {
			logger.info(`Not enough cards in deck in game ${this.server.fullName}. Reshuffling...`);

			this.server.state.set((state) => {
				state.drawDeck = this.server.dataset.cards.ids;
			});
		}

		const ids = shuffle(this.server.state.current.drawDeck).slice(0, draw);

		this.server.state.set((state) => {
			state.offeredCards = {
				keep,
				ids,
			};
		});
	}

	public async keepSync(picked: CardId[]): Promise<[true, null] | [false, string]> {
		if (!this.server.timeline.running) return [false, `Cannot keep cards when the game is not running.`];

		if (!this.server.state.current.offeredCards)
			return [false, `Cannot keep cards when there are no offered cards.`];

		if (picked.length !== this.server.state.current.offeredCards.keep)
			return [
				false,
				`Cannot keep ${picked.length} ${pluralize(picked.length, "card", "cards")}. Select ${this.server.state.current.offeredCards.keep} ${pluralize(this.server.state.current.offeredCards.keep, "card", "cards")} to keep.`,
			];

		const deduplicated = new Set(picked);

		if (deduplicated.size !== picked.length) return [false, `Cannot keep one card multiple times.`];

		for (const card of deduplicated)
			if (!this.server.state.current.offeredCards.ids.includes(card))
				return [false, `Cannot commit card ${card} because it was not offered.`];

		this.server.state.set((state) => {
			state.drawDeck = state.drawDeck.filter((card) => !deduplicated.has(card));
			state.offeredCards = null;
			state.hand.push(...deduplicated);
		});

		if (this.server.state.current.cardOffersQueue.length) {
			const offer = this.server.state.current.cardOffersQueue[0];

			this.server.state.set((state) => {
				state.cardOffersQueue.shift();
			});

			this.handleOfferSync(offer);
		}

		await this.server.state.commit();

		return [true, null];
	}

	public async keep(picked: CardId[]): Promise<void> {
		await this.server.schedule("CardsHandler.Keep", async () => {
			const [success, error] = await this.keepSync(picked);

			if (!success) throw new UserRequestError(error);
		});
	}
}
