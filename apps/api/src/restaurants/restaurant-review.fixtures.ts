import type { Restaurant } from "@hust-foodmap/contracts";

const examples = [
  { rating: 4, body: "Món nêm vừa miệng. Phần ăn hợp cho một bữa trưa nhanh." },
  { rating: 5, body: "Phần ăn khá đầy đặn, mình thấy hợp với ngân sách sinh viên." },
  { rating: 3, body: "Khẩu vị ổn. Nếu đi giờ trưa mình sẽ chừa thêm thời gian chờ." },
  { rating: 4, body: "Món lên còn nóng. Mình thích phần ăn hơn phần đồ uống." },
  { rating: 4, body: "Khẩu phần vừa đủ. Có thể thử gọi món khác vào lần sau." },
];

export function sampleReviews(restaurant: Restaurant) {
  const seed = Array.from(restaurant.id).reduce(
    (hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0,
    0,
  );
  return Array.from({ length: 3 + seed % 3 }, (_, index) => ({
    ...examples[(seed + index) % examples.length],
    id: `sample-${restaurant.id}-${index}`,
  }));
}
