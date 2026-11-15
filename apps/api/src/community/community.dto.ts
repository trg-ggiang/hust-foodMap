import { Transform } from "class-transformer";
import { IsEmail, IsString, Length, Matches, MaxLength, IsNumber, IsIn } from "class-validator";
import { normalizeStudentEmail } from "@hust-foodmap/contracts/student-email";

export class LoginDto {
  @Transform(({ value }) => typeof value === "string" ? normalizeStudentEmail(value) : value)
  @IsEmail({}, { message: "Email không hợp lệ." })
  @MaxLength(254)
  @Matches(/@sis\.hust\.edu\.vn$/, { message: "Chỉ chấp nhận email @sis.hust.edu.vn." })
  email!: string;

  @IsString()
  @Length(8, 128, { message: "Mật khẩu cần từ 8 đến 128 ký tự." })
  password!: string;
}

export class RegisterDto extends LoginDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @Length(1, 60, { message: "Tên hiển thị cần từ 1 đến 60 ký tự." })
  displayName!: string;
}

export class ReviewDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsIn([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], { message: "Chọn từ 1 đến 5 sao, bước 0,5." })
  rating!: number;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MaxLength(1000)
  comment!: string;
}
