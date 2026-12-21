import { NestFactory } from "@nestjs/core";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { AppModule } from "./app.module";
export async function createApp() {
  return configureApp(await NestFactory.create(AppModule));
}

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix("api");
  app.use((req: {method:string;headers:Record<string,string|undefined>},res:{status(n:number):{json(v:unknown):void};setHeader(k:string,v:string):void},next:()=>void) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    if(!['GET','HEAD','OPTIONS'].includes(req.method)) {
      const origin=req.headers.origin;
      const host=req.headers['x-forwarded-host'] || req.headers.host;
      const allowed=(process.env.CORS_ORIGINS||'http://localhost:5173,http://localhost:3001,http://127.0.0.1:5173,http://127.0.0.1:3001').split(',');
      const sameHost=origin && (()=>{try{return new URL(origin).host===host;}catch{return false;}})();
      if(req.headers['sec-fetch-site']==='cross-site'||(origin&&!sameHost&&!allowed.includes(origin))||!req.headers['content-type']?.startsWith('application/json')) {
        res.status(403).json({message:'リクエストが無効です。'});return;
      }
    }
    next();
  });
  app.enableCors({
    origin: (
      process.env.CORS_ORIGINS || "http://localhost:5173,http://localhost:3001"
    )
      .split(",")
      .map((origin) => origin.trim()),
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableShutdownHooks();
  return app;
}
