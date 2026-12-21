import nodemailer from "nodemailer";
import { Transform } from "class-transformer";
import sharp from "sharp";
import { randomUUID, randomInt, createHmac } from "node:crypto";
import { IsUUID, IsOptional } from "class-validator";
import {
  ForbiddenException,
  StreamableFile,
  NotFoundException,
  ParseUUIDPipe,
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  Param,
  Post,
  Put,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  HttpException,
} from "@nestjs/common";
import {
  IsEmail,
  IsInt,
  IsISO8601,
  IsString,
  IsIn,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { Pool } from "pg";
import { databaseUrl } from "../database-url";

const scrypt = promisify(scryptCallback);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
interface Request {
  headers: Record<string, string | undefined>;
  ip?: string;
  socket: { remoteAddress?: string };
}
interface Response {
  setHeader(name: string, value: string): void;
}
class LoginDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}
class RegisterDto extends LoginDto {
  @IsEmail()
  @MaxLength(254)
  @Matches(/@sis\.hust\.edu\.vn$/i, {
    message: "@sis.hust.edu.vn のメールを入力してください。",
  })
  declare email: string;

  @IsString() @MinLength(2) @MaxLength(80) name!: string;
}
class VerifyDto {
  @IsUUID() challenge!: string;
  @IsString() @Matches(/^[0-9]{6}$/) code!: string;
}
class ReviewDto {
  @IsInt() @Min(1) @Max(5) taste!: number;
  @IsInt() @Min(1) @Max(5) portion!: number;
  @IsInt() @Min(1) @Max(5) value!: number;
  @IsOptional() @IsString() @MaxLength(80000) photo?: string | null;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsString() @MaxLength(2000) body!: string;
}
class PlanDto {
  @IsString() @MaxLength(100) restaurantId!: string;
  @IsISO8601() arrival!: string;
  @IsInt() @Min(1) @Max(20) people!: number;
}
class CrowdDto {
  // Existing Postgres constraints store the middle level as "Vừa".
  @Transform(({ value }) => value === "Bình thường" ? "Vừa" : value)
  @IsIn(["Vắng", "Vừa", "Đông"]) level!: string;
}

@Injectable()
export class AccountService implements OnModuleDestroy {
  private readonly logger = new Logger(AccountService.name);
  private readonly pool = process.env.DATABASE_URL
    ? new Pool({
        connectionString: databaseUrl(process.env.DATABASE_URL),
        max: 5,
        connectionTimeoutMillis: 16000,
        idleTimeoutMillis: 90000,
        statement_timeout: 8000,
      })
    : null;
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();
  constructor() {
    this.pool?.on("error", () => undefined);
  }
  async onModuleDestroy() {
    await this.pool?.end();
  }
  async query(
    sql: string,
    params: unknown[] = [],
    onError?: (code: string | undefined) => void,
  ) {
    if (!this.pool)
      throw new ServiceUnavailableException("データベースが未設定です。");
    try {
      return (await this.pool.query(sql, params)).rows;
    } catch (e) {
      const code = (e as { code?: string }).code;
      onError?.(code);
      if (code === "42501")
        throw new ForbiddenException("店舗の管理権限が必要です。");
      if (code === "28000")
        throw new UnauthorizedException(
          "再ログインしてください。",
        );
      if (code === "23505")
        throw new BadRequestException(
          "メールが登録済みか、有効な予定があります。",
        );
      if (code === "23514")
        throw new BadRequestException(
          "本日の営業時間内を指定してください。",
        );
      if (code === "P0002")
        throw new BadRequestException(
          "店舗は掲載されていません。",
        );
      throw new ServiceUnavailableException(
        "データベースに接続できません。",
      );
    }
  }
  limit(req: Request) {
    const key = req.ip || req.socket.remoteAddress || "local";
    const now = Date.now();
    for (const [k, v] of this.attempts)
      if (v.until < now) this.attempts.delete(k);
    const entry = this.attempts.get(key) ?? {
      count: 0,
      until: now + 15 * 60000,
    };
    entry.count++;
    this.attempts.set(key, entry);
    if (entry.count > 30)
      throw new HttpException(
        "試行回数の上限に達しました。15分後に再試行してください。",
        429,
      );
  }
  async password(value: string, salt = randomBytes(16).toString("hex")) {
    const key = (await scrypt(value, salt, 64)) as Buffer;
    return `scrypt$${salt}$${key.toString("hex")}`;
  }
  async login(input: LoginDto, req: Request, res: Response) {
    this.limit(req);
    const [row] = await this.query(
      "SELECT * FROM foodmap.app_credentials($1)",
      [input.email],
    );
    const stored = row?.password_hash as string | undefined;
    const salt = stored?.split("$")[1] || "dummy-constant-salt";
    const candidate = await this.password(input.password, salt);
    const a = Buffer.from(candidate);
    const b = Buffer.from(stored || "");
    if (!row || row.locked || a.length !== b.length || !timingSafeEqual(a, b))
      throw new UnauthorizedException("メールアドレスかパスワードが違います。");
    return this.createSession(row.id, res);
  }
  async register(input: RegisterDto, req: Request, res: Response) {
    this.limit(req);
    const name = input.name.trim();
    if (name.length < 2)
      throw new BadRequestException("氏名は2文字以上です。");
    const email = input.email.toLowerCase();
    const user = process.env.GMAIL_USER?.trim();
    const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
    if (!user || !pass)
      throw new ServiceUnavailableException(
        "メール送信が未設定です。",
      );
    const challenge = randomUUID();
    const code = String(randomInt(100000, 1000000));
    const [row] = await this.query(
      "SELECT foodmap.begin_signup($1,$2,$3,$4,$5) ok",
      [
        email,
        challenge,
        this.otpHash(challenge, code),
        await this.password(input.password),
        name,
      ],
    );
    if (!row.ok)
      throw new HttpException("60秒後に再送できます。", 429);
    try {
      const mail = nodemailer.createTransport({
        service: "gmail",
        auth: { user, pass },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
      });
      await mail.sendMail({
        from: { name: "HUST FoodMap", address: user },
        to: email,
        subject: "【HUST FoodMap】アカウント登録用の認証コード",
        text: `認証コード：${code}\n登録画面にこの6桁のコードを入力してください。有効期限は10分です。\n登録に心当たりがない場合は、このメールを破棄してください。`,
        html: `<!doctype html>
          <html lang="ja"><body style="margin:0;background:#f6f4ef;color:#20354a;font-family:Arial,sans-serif">
            <div style="max-width:440px;margin:24px auto;padding:24px;background:white;border-radius:16px;line-height:1.7">
              <strong>HUST FoodMap</strong>
              <h1 style="font-size:22px">メールアドレスの確認</h1>
              <p>登録画面に以下の6桁の認証コードを入力してください。</p>
              <div style="background:#f6f4ef;border:1px solid #dfdbd3;border-radius:12px;text-align:center;padding:16px">
                認証コード<br>
                <strong style="font:700 30px monospace;letter-spacing:5px">${code}</strong>
              </div>
              <p>有効期限は発行から10分です。コードは他の人に教えないでください。</p>
              <small>登録に心当たりがない場合は、このメールを破棄してください。</small>
            </div>
          </body></html>`,
      });
    } catch (error) {
      const smtp = error as { code?: unknown; responseCode?: unknown } | null;
      const code = typeof smtp?.code === "string" && /^[A-Z0-9_]{1,32}$/.test(smtp.code)
        ? smtp.code : "UNKNOWN";
      const responseCode = typeof smtp?.responseCode === "number"
        && Number.isInteger(smtp.responseCode) && smtp.responseCode >= 400 && smtp.responseCode <= 599
        ? smtp.responseCode : null;
      this.logger.warn(`OTP SMTP send failed: ${code}${responseCode ? ` (${responseCode})` : ""}`);
      throw new ServiceUnavailableException(
        "メールを送信できません。60秒後に再試行してください。",
      );
    }
    return { challenge };
  }
  private otpHash(challenge: string, code: string) {
    const secret = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
    if (!secret)
      throw new ServiceUnavailableException("メール送信が未設定です。");
    return createHmac("sha256", secret)
      .update(challenge + ":" + code)
      .digest("hex");
  }
  async verify(input: VerifyDto, req: Request, res: Response) {
    this.limit(req);
    const [row] = await this.query("SELECT foodmap.finish_signup($1,$2) id", [
      input.challenge,
      this.otpHash(input.challenge, input.code),
    ]);
    if (!row.id)
      throw new BadRequestException(
        "コードが無効です。5回失敗した場合は再送してください。",
      );
    return this.createSession(row.id, res);
  }
  private readonly cookieName = process.env.FOODMAP_DEMO === "true"
    ? "foodmap_demo_session" : "foodmap_session";
  cookie(res: Response, token: string) {
    res.setHeader(
      "Set-Cookie",
      `${this.cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token ? 1209600 : 0}${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`,
    );
    res.setHeader("Cache-Control", "no-store");
  }
  async createSession(id: string, res: Response) {
    const token = randomBytes(32).toString("hex");
    await this.query("SELECT foodmap.app_session($1,$2)", [id, digest(token)]);
    this.cookie(res, token);
    return this.action(token, "state");
  }
  token(req: Request) {
    return (
      req.headers.cookie?.match(
        new RegExp(`(?:^|;\\s*)${this.cookieName}=([a-f0-9]{64})(?:;|$)`),
      )?.[1] || ""
    );
  }
  sessionHash(req: Request) {
    const token = this.token(req);
    return token ? digest(token) : null;
  }
  async adminCatalog(
    req: Request,
    input: unknown,
    onError: (code: string | undefined) => void,
  ) {
    const hash = this.sessionHash(req);
    if (!hash)
      throw new UnauthorizedException("ログインが必要です。");
    const [row] = await this.query(
      "SELECT foodmap.admin_catalog($1,$2::jsonb) AS data",
      [hash, input === null ? null : JSON.stringify(input)],
      onError,
    );
    return row.data;
  }
  async action(token: string, action: string, input: unknown = {}) {
    if (!token)
      throw new UnauthorizedException(
        "ログインが必要です。",
      );
    const [row] = await this.query(
      "SELECT foodmap.app_action($1,$2,$3::jsonb) state",
      [digest(token), action, JSON.stringify(input)],
    );
    return row.state;
  }
  async crowd(token: string, id: string, level: string) {
    if (!token)
      throw new UnauthorizedException("ログインが必要です。");
    const [row] = await this.query("SELECT foodmap.app_crowd($1,$2,$3) state", [
      digest(token),
      id,
      level,
    ]);
    return row.state;
  }
}

@Controller("auth")
class AuthController {
  constructor(private readonly accounts: AccountService) {}
  @Post("register") register(
    @Body() body: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.accounts.register(body, req, res);
  }
  @Post("verify") verify(
    @Body() body: VerifyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.accounts.verify(body, req, res);
  }
  @Post("login") login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.accounts.login(body, req, res);
  }
  @Get("session") async session(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader("Cache-Control", "no-store");
    const token = this.accounts.token(req);
    if (!token) return { user: null, saved: [], plan: null, reviews: {} };
    try {
      return await this.accounts.action(token, "state");
    } catch (e) {
      if (e instanceof UnauthorizedException) {
        this.accounts.cookie(res, "");
        return { user: null, saved: [], plan: null, reviews: {} };
      }
      throw e;
    }
  }
  @Post("logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = this.accounts.token(req);
    if (token) {
      try {
        await this.accounts.action(token, "logout");
      } catch (e) {
        if (!(e instanceof UnauthorizedException)) throw e;
      }
    }
    this.accounts.cookie(res, "");
    return { ok: true };
  }
}
@Controller("me")
class MeController {
  constructor(private readonly accounts: AccountService) {}
  @Put("saved/:id") save(@Param("id") id: string, @Req() req: Request) {
    return this.accounts.action(this.accounts.token(req), "save", {
      restaurantId: id,
    });
  }
  @Delete("saved/:id") unsave(@Param("id") id: string, @Req() req: Request) {
    return this.accounts.action(this.accounts.token(req), "unsave", {
      restaurantId: id,
    });
  }
  @Put("reviews/:id") async review(
    @Param("id") id: string,
    @Body() body: ReviewDto,
    @Req() req: Request,
  ) {
    if (!this.accounts.token(req)) throw new UnauthorizedException();
    if (body.photo != null) {
      try {
        const bytes = await sharp(Buffer.from(body.photo, "base64"), {
          limitInputPixels: 1500000,
        })
          .rotate()
          .resize({
            width: 960,
            height: 960,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 75 })
          .toBuffer();
        if (bytes.length > 80000) throw Error();
        body.photo = bytes.toString("base64");
      } catch {
        throw new BadRequestException("画像の形式またはサイズが無効です。");
      }
    }
    return this.accounts.action(this.accounts.token(req), "review", {
      ...body,
      restaurantId: id,
    });
  }
  @Put("crowd/:id") crowd(
    @Param("id") id: string,
    @Body() body: CrowdDto,
    @Req() req: Request,
  ) {
    return this.accounts.crowd(this.accounts.token(req), id, body.level);
  }
  @Put("plan") plan(@Body() body: PlanDto, @Req() req: Request) {
    return this.accounts.action(this.accounts.token(req), "plan", body);
  }
  @Delete("plan") cancel(@Req() req: Request) {
    return this.accounts.action(this.accounts.token(req), "cancel");
  }
  @Post("plan/checkin") checkin(@Req() req: Request) {
    return this.accounts.action(this.accounts.token(req), "checkin");
  }
}
@Controller()
class ActivityController {
  constructor(private readonly accounts: AccountService) {}
  @Get("review-photos/:id") async photo(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const [row] = await this.accounts.query(
      "SELECT photo FROM foodmap.public_reviews WHERE id=$1",
      [id],
    );
    if (!row?.photo) throw new NotFoundException();
    return new StreamableFile(row.photo, { type: "image/webp" });
  }
  @Get("me/venues") async venues(@Req() req: Request) {
    const hash = this.accounts.sessionHash(req);
    if (!hash) throw new UnauthorizedException();
    return this.accounts.query("SELECT * FROM foodmap.staff_venues($1)", [
      hash,
    ]);
  }
  @Put("admin/crowd/:id") async report(
    @Param("id") id: string,
    @Body() body: CrowdDto,
    @Req() req: Request,
  ) {
    const hash = this.accounts.sessionHash(req);
    if (!hash) throw new UnauthorizedException();
    await this.accounts.query("SELECT foodmap.report_crowd($1,$2,$3,true)", [
      hash,
      id,
      body.level,
    ]);
    return { ok: true };
  }
}
@Module({
  controllers: [AuthController, MeController, ActivityController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
