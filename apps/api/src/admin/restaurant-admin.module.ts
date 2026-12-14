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
  if (code === '42501') throw new ForbiddenException('Tài khoản này chưa có quyền quản lý quán.');
  if (code === '23505') throw new ConflictException('Tên và địa chỉ quán hoặc liên kết nguồn đã được sử dụng.');
  if (code === 'P0002') throw new NotFoundException('Quán không còn trong danh sách. Hãy tải lại trang.');
  if (code === '22023' || code === '23514' || code === '22007') {
    throw new BadRequestException('Thông tin quán chưa hợp lệ. Hãy kiểm tra tọa độ, giá, giờ mở cửa và ảnh.');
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
        throw new BadRequestException('Nhập ít nhất một nhóm món và bỏ các nhóm trùng nhau.');
      }
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      const hours = input.hours ?? [];
      if (hours.some(pair => !Array.isArray(pair) || pair.length !== 2
        || !pair.every(value => typeof value === 'string' && time.test(value)) || pair[0] >= pair[1])) {
        throw new BadRequestException('Giờ đóng phải sau giờ mở trong cùng ngày.');
      }
      if (input.latitude == null || input.longitude == null || input.duration == null) {
        throw new BadRequestException('Nhập vĩ độ, kinh độ và thời gian ghé trước khi lưu quán.');
      }
      if ((input.priceMin == null) !== (input.priceMax == null) || (input.priceMin ?? 0) > (input.priceMax ?? 0)) {
        throw new BadRequestException('Nhập đủ hai mức giá, với giá cao nhất lớn hơn hoặc bằng giá thấp nhất.');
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
