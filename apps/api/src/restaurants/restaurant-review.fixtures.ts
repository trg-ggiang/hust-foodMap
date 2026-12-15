import type { Restaurant, SampleRestaurantReview } from "@hust-foodmap/contracts";

const examples = [
  { rating: 4, body: "Món nêm vừa miệng. Phần ăn hợp cho một bữa trưa nhanh." },
  { rating: 5, body: "Phần ăn khá đầy đặn, mình thấy hợp với ngân sách sinh viên." },
  { rating: 3, body: "Khẩu vị ổn. Nếu đi giờ trưa mình sẽ chừa thêm thời gian chờ." },
  { rating: 4, body: "Món lên còn nóng. Mình thích phần ăn hơn phần đồ uống." },
  { rating: 4, body: "Khẩu phần vừa đủ. Có thể thử gọi món khác vào lần sau." },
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
