import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  usuario: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  senha: string;
}
