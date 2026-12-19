import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  Module, NotFoundException, Param, ParseUUIDPipe, Post, Req, StreamableFile,
} from '@nestjs/common';
import {
  ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, IsUUID,
  Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { AccountModule, AccountService } from '../account/account.module';

class SaveRestaurantDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsString() @MinLength(3) @MaxLength(300) address!: string;
  @IsOptional() @Matches(/^(?:[+]?[0-9]{8,15})?$/) phone?:string;
  @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(2048) sourceUrl!: string;
  @IsIn(['draft', 'active', 'inactive']) status!: 'draft' | 'active' | 'inactive';
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000000) priceMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000000) priceMax?: number;
  @IsOptional() @IsInt() @Min(1) @Max(720) duration?: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsString({ each: true })
  @MaxLength(80, { each: true }) categories?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(8) hours?: [string, string][];
  @IsOptional() @IsString() @MaxLength(80000) @Matches(/^[A-Za-z0-9+/]+={0,2}$/) photo?: string;
}

function catalogError(code: string | undefined) {
  if (code === '42501') throw new ForbiddenException('店舗の管理権限がありません。');
  if (code === '23505') throw new ConflictException('店舗名・住所または出典URLが重複しています。');
  if (code === 'P0002') throw new NotFoundException('店舗は掲載されていません。');
  if (code === '22023' || code === '23514' || code === '22007') {
    throw new BadRequestException('店舗情報が無効です。');
  }
}

@Controller('admin/restaurants')
class RestaurantAdminController {
  constructor(private readonly accounts: AccountService) {}

  @Get() list(@Req() request: Parameters<AccountService['token']>[0]) {
    return this.accounts.adminCatalog(request, null, catalogError);
  }

  @Post() save(@Req() request: Parameters<AccountService['token']>[0], @Body() input: SaveRestaurantDto) {
    if (input.status !== 'draft') {
      const categories = (input.categories ?? []).map(value => value.trim()).filter(Boolean);
      if (!categories.length || new Set(categories.map(value => value.toLowerCase())).size !== categories.length) {
        throw new BadRequestException('重複のないジャンルを1件以上入力してください。');
      }
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      const hours = input.hours ?? [];
      if (hours.some(pair => !Array.isArray(pair) || pair.length !== 2
        || !pair.every(value => typeof value === 'string' && time.test(value)) || pair[0] >= pair[1])) {
        throw new BadRequestException('閉店時刻は開店時刻より後にしてください。');
      }
      if (input.latitude == null || input.longitude == null || input.duration == null) {
        throw new BadRequestException('緯度・経度・滞在時間を入力してください。');
      }
      if ((input.priceMin == null) !== (input.priceMax == null) || (input.priceMin ?? 0) > (input.priceMax ?? 0)) {
        throw new BadRequestException('最低価格と最高価格を正しく入力してください。');
      }
      input.categories = categories;
    }
    return this.accounts.adminCatalog(request, input, catalogError);
  }
}

@Controller('restaurant-photos')
class RestaurantPhotoController {
  constructor(private readonly accounts: AccountService) {}

  @Get(':id') async find(@Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Parameters<AccountService['token']>[0]) {
    const [row] = await this.accounts.query('SELECT foodmap.restaurant_photo($1::uuid,$2) AS bytes',
      [id, this.accounts.sessionHash(request)]);
    if (!row?.bytes) throw new NotFoundException();
    return new StreamableFile(row.bytes, { type: 'image/webp' });
  }
}

@Module({ imports: [AccountModule], controllers: [RestaurantAdminController, RestaurantPhotoController] })
export class RestaurantAdminModule {}
