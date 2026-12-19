import type { Restaurant, SampleRestaurantReview } from "@hust-foodmap/contracts";

const examples = [
  { rating: 4, body: "味付けがちょうどよく、手早い昼食にぴったりです。" },
  { rating: 5, body: "量が多く、学生にも手頃です。" },
  { rating: 3, body: "味は良好。昼は待ち時間に余裕を。" },
  { rating: 4, body: "料理は熱々。飲み物より料理が好みでした。" },
  { rating: 4, body: "量は十分。次は別の料理も試したいです。" },
];

function sampleSeed(id: string) {
  return Array.from(id).reduce(
    (hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0,
    0,
  );
}

export function sampleReviews(restaurant: Restaurant): SampleRestaurantReview[] {
  const seed = sampleSeed(restaurant.id);
  return Array.from({ length: 3 + seed % 3 }, (_, index) => ({
    ...examples[(seed + index) % examples.length],
    id: `sample-${restaurant.id}-${index}`,
    image: restaurant.image,
  }));
}

export function sampleRestaurantDetails(restaurant: Restaurant): Restaurant["sample"] {
  const sample: NonNullable<Restaurant["sample"]> = {};
  if (!restaurant.phone?.trim()) {
    const suffix = String(1 + sampleSeed(restaurant.id) % 999).padStart(3, "0");
    sample.phone = `0000 000 ${suffix}`;
  }
  if (!restaurant.hours?.length) sample.hours = [["09:00", "21:00"]];
  if (!restaurant.reviews) {
    const reviews = sampleReviews(restaurant);
    sample.rating = {
      average: reviews.reduce((total, review) => total + review.rating, 0) / reviews.length,
      count: reviews.length,
    };
  }
  return Object.keys(sample).length ? sample : undefined;
}
