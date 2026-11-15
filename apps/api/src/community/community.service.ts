import { ConflictException, HttpException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { StudentUser, RestaurantReview } from "@hust-foodmap/contracts";
import { restaurants } from "../restaurants/restaurant.fixtures";
import { LoginDto, RegisterDto, ReviewDto } from "./community.dto";
import { createSampleReviews } from "./review.fixtures";

const derive = promisify(scrypt);
const SESSION_MS = 8 * 60 * 60 * 1000;
export const SESSION_COOKIE = "foodmap_session";
type Account = { user: StudentUser; salt: string; hash: Buffer };

// Deliberately transient trial data: no database, email delivery or ownership verification.
@Injectable()
export class CommunityService {
  private accounts = new Map<string, Account>();
  private sessions = new Map<string, { user: StudentUser; expires: number }>();
  private reviews = new Map<string, Map<string, RestaurantReview>>();
  private attempts = new Map<string, { count: number; until: number }>();

  constructor() {
    for (const review of createSampleReviews()) {
      const records = this.reviews.get(review.restaurantId) ?? new Map<string, RestaurantReview>();
      records.set(review.author.id, review);
      this.reviews.set(review.restaurantId, records);
    }
  }

  limit(ip: string) {
    const now = Date.now();
    for (const [key, value] of this.attempts) if (value.until <= now) this.attempts.delete(key);
    const value = this.attempts.get(ip) ?? { count: 0, until: now + 60_000 };
    if (value.count >= 15 || this.attempts.size >= 5000)
      throw new HttpException("Bạn thao tác quá nhanh. Hãy thử lại sau một phút.", 429);
    value.count++;
    this.attempts.set(ip, value);
  }

  async register(input: RegisterDto): Promise<StudentUser> {
    if (this.accounts.has(input.email)) throw new ConflictException("Email đã được đăng ký.");
    if (this.accounts.size >= 1000) throw new HttpException("Phiên thử nghiệm đã đầy.", 503);
    const salt = randomBytes(16).toString("hex");
    const hash = await derive(input.password, salt, 32) as Buffer;
    // Recheck after asynchronous hashing to avoid duplicate concurrent registrations.
    if (this.accounts.has(input.email)) throw new ConflictException("Email đã được đăng ký.");
    const user = { id: randomUUID(), email: input.email, displayName: input.displayName };
    this.accounts.set(input.email, { user, salt, hash });
    return user;
  }

  async login(input: LoginDto): Promise<StudentUser> {
    const account = this.accounts.get(input.email);
    const hash = await derive(input.password, account?.salt ?? "foodmap-unknown-account", 32) as Buffer;
    if (!account || !timingSafeEqual(hash, account.hash))
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng.");
    return account.user;
  }

  private token(cookie?: string) {
    return cookie?.split(";").map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  }
  session(cookie?: string): StudentUser | null {
    const token = this.token(cookie);
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session || session.expires <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }
    return session.user;
  }
  requireUser(cookie?: string) {
    const user = this.session(cookie);
    if (!user) throw new UnauthorizedException("Đăng nhập bằng email @sis.hust.edu.vn để viết đánh giá.");
    return user;
  }
  revoke(cookie?: string) {
    const token = this.token(cookie);
    if (token) this.sessions.delete(token);
  }
  createSession(user: StudentUser, previousCookie?: string) {
    for (const [key, session] of this.sessions) if (session.expires <= Date.now()) this.sessions.delete(key);
    if (this.sessions.size >= 5000) throw new HttpException("Phiên thử nghiệm đã đầy.", 503);
    this.revoke(previousCookie);
    const token = randomBytes(32).toString("hex");
    this.sessions.set(token, { user, expires: Date.now() + SESSION_MS });
    return `${SESSION_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
  }
  clearCookie() {
    return `${SESSION_COOKIE}=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
  }
  private checkRestaurant(id: string) {
    if (!restaurants.some(restaurant => restaurant.id === id)) throw new NotFoundException("Không tìm thấy quán.");
  }
  list(id: string) {
    this.checkRestaurant(id);
    return [...(this.reviews.get(id)?.values() ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  save(id: string, user: StudentUser, input: ReviewDto) {
    this.checkRestaurant(id);
    const records = this.reviews.get(id) ?? new Map<string, RestaurantReview>();
    const previous = records.get(user.id);
    records.set(user.id, {
      id: previous?.id ?? randomUUID(), restaurantId: id,
      author: { id: user.id, displayName: user.displayName },
      rating: input.rating, comment: input.comment, updatedAt: new Date().toISOString(), source: "trial",
    });
    this.reviews.set(id, records);
    return this.list(id);
  }
}
