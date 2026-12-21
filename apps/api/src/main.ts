import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApp } from "./create-app";
async function bootstrap() {
  const app = configureApp(await NestFactory.create(AppModule));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void bootstrap().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
