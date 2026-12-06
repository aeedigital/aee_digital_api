import { Module } from '@nestjs/common';
import { PersistenceModule } from '../infra/persistence/persistence.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { LoginThrottle } from './login-throttle';
import { EscopoService } from './escopo.service';
import { AuthGuard } from './auth.guard';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [PersistenceModule.forRoot()],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, TokenService, LoginThrottle, EscopoService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [AuthService, PasswordService, TokenService, EscopoService],
})
export class AuthModule {}
