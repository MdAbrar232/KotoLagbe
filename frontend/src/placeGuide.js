const mall = /\b(malls?|shopping (centres?|centers?|complex(?:es)?|plazas?|malls?|arcades?)|retail (centres?|centers?))\b|শপিং (মল|সেন্টার|কমপ্লেক্স)/i;
const market = /\b(markets?|bazaars?|bazars?|haats?)\b|বাজার/i;
const cafe = /\b(cafes?|coffee|tea shop|bakery)\b|ক্যাফে/i;
const dining = /\b(restaurants?|food courts?|food|dining|eater(?:y|ies)|canteens?)\b|রেস্তোরাঁ/i;
const culture = /\b(cultur\w*|historic\w*|heritage|landmarks?|monuments?|museums?|theatres?|theaters?|forts?)\b/i;
const park = /\b(parks?|gardens?|playgrounds?)\b|উদ্যান/i;

function words(value) {
  return String(value ?? "").normalize("NFC").replace(/é/gi, "e").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim();
}

export function placeKind(place) {
  const category = words(place?.category);
  const name = words(place?.name);

  // A restaurant inside a mall keeps its own category.
  if (cafe.test(category)) return "cafe";
  if (dining.test(category)) return "restaurant";
  if (mall.test(category)) return "mall";
  if (/\bsuper\s?markets?\b|মুদি/i.test(category)) return "other";
  if (culture.test(category)) return "culture";
  if (park.test(category)) return "park";
  if (/\b(neighbou?rhood|district|residential area)\b/i.test(category)) return "area";

  // Older listings can have a general retail category or only a name.
  if (!category || market.test(category) || /\b(shopping|retail|shop|store|other|commercial)\b/i.test(category)) {
    if (mall.test(name) || /^(jamuna future park|bashundhara city|বসুন্ধরা সিটি|যমুনা ফিউচার পার্ক)$/i.test(name)) return "mall";
    if (/\bsuper\s?markets?\b/i.test(name)) return "other";
    if (market.test(category) || market.test(name)) return "market";
  }
  return "other";
}

export function isLalbaghFort(name) {
  return /^(?:lalbagh (?:fort|kella)|লালবাগ কেল্লা)(?:,? (?:old )?dhaka)?$/i.test(words(name));
}

export function isKarwanBazar(name) {
  return /^(?:(?:karwan|kawran|karow[ay]n) (?:ba[sz]a{1,2}r|market)|কারওয়ান বাজার|কারওয়ান বাজার)(?:,? dhaka)?$/i.test(words(name));
}

export const directoryCategories = [
  ["", "All"], ["Cafe", "Cafes"], ["Restaurant", "Restaurants"], ["mall", "Malls"],
  ["market", "Markets"], ["park", "Parks"], ["culture", "Culture"],
];

export const budgets = [
  { label: "Under ৳300", min: 0, max: 300 },
  { label: "৳300–800", min: 300, max: 800 },
  { label: "৳800+", min: 800, max: Infinity },
];

export function visitSpend(place) {
  const raw = place.average_spend_per_visit;
  if (raw == null || String(raw).trim() === "") return null;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : null;
}

export function matchesBudget(place, budget) {
  if (!budget) return true;
  const amount = visitSpend(place);
  return amount !== null && amount >= budget.min && amount < budget.max;
}

export function approvedPlacePhoto(photos, placeId) {
  return Array.isArray(photos) && placeId != null && photos.find(photo =>
    photo?.status === "approved" && String(photo.place) === String(placeId)
    && photo.image
  );
}
