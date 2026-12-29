/** The Exchange's goods, each a picture of the thing: its own bottle, scroll or cord, sculpted and lit in its colour. */
import { Art } from './art';

export type ShopArtId = 'hp' | 'mp' | 'fatigue' | 'survey' | 'flash' | 'cord' | 'ember' | 'revive';

/** The Exchange calls the flask it throws `ember`; the Forge's Ember is a coal. */
export const goodOf = (id: ShopArtId) => (id === 'ember' ? 'fireflask' : id);
export const ShopArt = ({ id, size = 56 }: { id: ShopArtId; size?: number }) => <Art sheet="goods" name={goodOf(id)} size={size} class="shopart" />;
