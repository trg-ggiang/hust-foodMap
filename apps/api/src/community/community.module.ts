import { Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Header, Headers, HttpCode, Injectable, Module, Param, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { CommunityService } from "./community.service";
import { LoginDto, RegisterDto, ReviewDto } from "./community.dto";

@Injectable()
class BrowserMutationGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    // A non-simple header prevents cross-site HTML form submissions; CORS limits
    // which origins may send this header. Authentication is checked separately.
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (request.headers["x-foodmap-client"] !== "web") throw new ForbiddenException("Yêu cầu không hợp lệ.");
    return true;
  }
}

@Controller("auth")
class AuthController {
  constructor(private readonly community: CommunityService) {}

  @Get("session")
  @Header("Cache-Control", "no-store")
  session(@Headers("cookie") cookie?: string) {
    return { user: this.community.session(cookie), source: "trial" };
  }

  @Post("register")
  @UseGuards(BrowserMutationGuard)
  @Header("Cache-Control", "no-store")
  async register(@Body() input: RegisterDto, @Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    this.community.limit(request.socket.remoteAddress ?? "unknown");
    const user = await this.community.register(input);
    response.setHeader("Set-Cookie", this.community.createSession(user, request.headers.cookie));
    return { user, source: "trial" };
  }

  @Post("login")
  @HttpCode(200)
  @UseGuards(BrowserMutationGuard)
  @Header("Cache-Control", "no-store")
  async login(@Body() input: LoginDto, @Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    this.community.limit(request.socket.remoteAddress ?? "unknown");
    const user = await this.community.login(input);
    response.setHeader("Set-Cookie", this.community.createSession(user, request.headers.cookie));
    return { user, source: "trial" };
  }

  @Post("logout")
  @HttpCode(200)
  @UseGuards(BrowserMutationGuard)
  @Header("Cache-Control", "no-store")
  logout(@Headers("cookie") cookie: string | undefined, @Res({ passthrough: true }) response: ServerResponse) {
    this.community.revoke(cookie);
    response.setHeader("Set-Cookie", this.community.clearCookie());
    return { user: null, source: "trial" };
  }
}

@Controller("restaurants/:id/reviews")
class ReviewsController {
  constructor(private readonly community: CommunityService) {}
  @Get()
  @Header("Cache-Control", "no-store")
  list(@Param("id") id: string) {
    return { data: this.community.list(id), source: "trial" };
  }
  @Put("mine")
  @UseGuards(BrowserMutationGuard)
  @Header("Cache-Control", "no-store")
  save(@Param("id") id: string, @Body() input: ReviewDto, @Headers("cookie") cookie?: string) {
    const user = this.community.requireUser(cookie);
    return { data: this.community.save(id, user, input), source: "trial" };
  }
}

@Module({ controllers: [AuthController, ReviewsController], providers: [CommunityService, BrowserMutationGuard] })
export class CommunityModule {}
