import { Controller, Get, Module } from "@nestjs/common";
import { RestaurantsModule } from "./restaurants/restaurants.module";
import { AccountModule } from './account/account.module';
import { RestaurantAdminModule } from './admin/restaurant-admin.module';
@Controller("health")
class HealthController {
  @Get() health() {
    return { status: "ok", service: "hust-foodmap-api", dataSource: process.env.CATALOG_SOURCE || 'database' };
  }
}
@Module({ imports: [RestaurantsModule, AccountModule, RestaurantAdminModule], controllers: [HealthController] })
export class AppModule {}
