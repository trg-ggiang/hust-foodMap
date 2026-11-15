import type { RestaurantReview } from "@hust-foodmap/contracts";

// Invented comments for the sample restaurant catalog; not real student reviews.
const comments: Record<string, [string, number, string][]> = {
  com: [
    ["Minh Anh", 4.5, "Cơm gà sốt teriyaki vừa miệng, phần cơm khá đầy. Giá phù hợp cho bữa trưa sinh viên."],
    ["Quang Huy", 4, "Mình gọi cơm thịt kho trứng, đồ ăn nóng và lên món nhanh. Giờ trưa hơi đông nên nên đến sớm một chút."],
    ["Thu Hà", 4.5, "Cơm sườn thơm, có rau ăn kèm. Quán có điều hòa nên ngồi ăn khá dễ chịu."],
  ],
  bun: [
    ["Ngọc Linh", 4.5, "Thịt nướng thơm, nước chấm vừa miệng. Một suất bún chả đủ no cho buổi chiều đi học."],
    ["Đức Anh", 4, "Bún và rau được để riêng, mang về khá tiện. Buổi trưa chờ hơi lâu nhưng đồ ăn vẫn nóng."],
    ["Mai Phương", 3.5, "Chả ngon nhưng nước chấm hơi ngọt so với khẩu vị của mình. Có thể xin thêm chanh để dễ ăn hơn."],
  ],
  banh: [
    ["Hoàng Nam", 4.5, "Bánh mì giòn, nhân khá đầy so với giá. Phù hợp mua nhanh trước giờ vào lớp."],
    ["Khánh Chi", 4, "Pate béo vừa, dưa góp giúp đỡ ngấy. Mình thích gọi ít sốt để vỏ bánh giữ giòn lâu hơn."],
    ["Tuấn Minh", 4, "Làm bánh nhanh và đóng gói gọn. Lúc đông khách nên nói rõ có ăn cay hay không."],
  ],
  pho: [
    ["Bảo Ngọc", 4.5, "Nước dùng thơm, thịt bò mềm. Ăn sáng một bát là khá no, quán ở gần trường nên tiện ghé."],
    ["Trung Kiên", 4, "Bánh phở mềm, có đủ rau và gia vị trên bàn. Giá nhỉnh hơn cơm nhưng khẩu phần ổn."],
    ["Hải Yến", 3.5, "Phở dễ ăn, nước dùng hơi đậm với mình. Giờ cao điểm chỗ ngồi hơi sát nhau."],
  ],
  chay: [
    ["Phương Thảo", 4.5, "Món chay có rau và đậu đa dạng, ăn không bị ngấy. Giá nhẹ nhàng, hợp đổi bữa giữa tuần."],
    ["Gia Bảo", 4, "Mình không ăn chay thường xuyên nhưng thấy phần cơm khá ngon và đủ no. Rau được nấu vừa chín."],
    ["Hồng Nhung", 4, "Không gian yên tĩnh, món ăn thanh vị. Nên hỏi món còn sẵn trước khi chọn để đỡ chờ."],
  ],
  cafe: [
    ["Anh Thư", 4.5, "Đồ uống dễ uống, có chỗ ngồi trao đổi bài cùng bạn. Mình gọi ít đường thấy vừa miệng."],
    ["Việt Hoàng", 4, "Cà phê thơm, quán có chỗ để xe. Buổi chiều hơi đông nên nhóm đông người nên đến sớm."],
    ["Thanh Tâm", 3.5, "Không gian ổn để nghỉ giữa các tiết. Đồ uống hơi ngọt theo khẩu vị của mình, lần sau sẽ giảm đường."],
  ],
};

export function createSampleReviews(): RestaurantReview[] {
  return Object.entries(comments).flatMap(([restaurantId, reviews]) => reviews.map(([displayName, rating, comment], index) => ({
    id: `sample-review-${restaurantId}-${index + 1}`,
    restaurantId,
    author: { id: `sample-author-${restaurantId}-${index + 1}`, displayName },
    rating, comment, source: "sample" as const,
    updatedAt: `2026-10-${13 - index}T05:00:00.000Z`,
  })));
}
