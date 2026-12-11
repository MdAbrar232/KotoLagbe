import cafe from "./assets/guide/cafe.webp";
import food from "./assets/guide/food.webp";
import outdoors from "./assets/guide/outdoors.webp";
import culture from "./assets/guide/culture.webp";
import campus from "./assets/guide/campus.webp";
import market from "./assets/guide/market.webp";
import neighbourhood from "./assets/guide/neighbourhood.webp";

const covers = [
  [/café|cafe|coffee|tea shop|bakery/i, cafe],
  [/restaurant|food|dining|eatery|canteen/i, food],
  [/park|garden|lake|outdoor|recreation/i, outdoors],
  [/museum|cultur|historic|monument|landmark/i, culture],
  [/university|college|school|education/i, campus],
  [/shop|market|bazaar|mall/i, market],
];

export default function PlaceArtwork({ category }) {
  const cover = covers.find(([pattern]) => pattern.test(category))?.[1] ?? neighbourhood;
  return <img className="place-artwork" src={cover} alt="" loading="lazy" decoding="async" />;
}
