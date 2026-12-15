import { Injectable, NotFoundException } from "@nestjs/common";
import type { DataEnvelope, Restaurant } from "@hust-foodmap/contracts";
import { matchesFoodGroup } from "@hust-foodmap/contracts/food-groups";
import { restaurants } from "./restaurant.fixtures";
import { RestaurantQueryDto } from "./restaurant-query.dto";
import { sampleRestaurantDetails, sampleReviews } from "./restaurant-review.fixtures";
import { CatalogRepository } from "./catalog.repository";
const sampleCatalog = {
  source: "sample" as const,
  updatedAt: null,
  data: restaurants.map((restaurant) => ({ ...restaurant, dataSource: "sample" })),
};
const publicRestaurant = (row: Restaurant): Restaurant => ({
  ...row,
  crowd: row.crowd === "Vừa" ? "Bình thường" : row.crowd,
  sample: sampleRestaurantDetails(row),
});
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
@Injectable()
export class RestaurantsService {
  constructor(private readonly catalog: CatalogRepository) {}
  async reviews(id: string) {
    const { data: restaurant } = await this.get(id);
    return { data: await this.catalog.reviews(id), samples: sampleReviews(restaurant) };
  }
  async list(query: RestaurantQueryDto): Promise<DataEnvelope<Restaurant[]>> {
    const envelope = process.env.CATALOG_SOURCE === 'sample'
      ? sampleCatalog
      : await this.catalog.load();
    const q = normalize(query.q || "");
    return {
      source: envelope.source,
      updatedAt: envelope.updatedAt,
      data: envelope.data.filter(
        (r) =>
          (!q ||
            normalize(
              `${r.name} ${r.category} ${r.categories?.join(" ") ?? ""} ${r.address} ${r.reason} ${r.menu.map((m) => m.name).join(" ")}`,
            ).includes(q)) &&
          (!query.category || matchesFoodGroup(r, query.category)) &&
          (query.maxPrice === undefined || (r.priceKnown !== false && r.price <= query.maxPrice)) &&
          (query.openOnly !== "true" || r.open),
      ).map(publicRestaurant),
    };
  }
  async get(id: string): Promise<DataEnvelope<Restaurant>> {
    const envelope = process.env.CATALOG_SOURCE === 'sample'
      ? sampleCatalog
      : await this.catalog.load(id);
    const restaurant = envelope.data.find((r) => r.id === id);
    if (!restaurant) throw new NotFoundException("Restaurant not found");
    return { data: publicRestaurant(restaurant), source: envelope.source, updatedAt: envelope.updatedAt };
  }
}
