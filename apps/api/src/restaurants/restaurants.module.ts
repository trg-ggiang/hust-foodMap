import { Module } from "@nestjs/common";
import { RestaurantsController } from "./restaurants.controller";
import { RestaurantsService } from "./restaurants.service";
import { CatalogRepository } from "./catalog.repository";
@Module({
  controllers: [RestaurantsController],
  providers: [RestaurantsService, CatalogRepository],
})
export class RestaurantsModule {}
