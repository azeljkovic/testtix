import { Body, Controller, Delete, Get, Header, HttpCode, Patch, Post, Put } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { CurrentSession, CurrentUser, Public } from '../auth/auth.decorators.js';
import type { AuthenticatedSession } from '../auth/session.service.js';
import type { User } from '../generated/prisma/client.js';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import {
  AccountDetailsDto,
  ChangePasswordRequestDto,
  ConfirmEmailChangeRequestDto,
  RequestEmailChangeRequestDto,
  UpdateAccountRequestDto,
} from './account.schemas.js';
import { AccountService, CONFIRM_EMAIL_CHANGE_PATH } from './account.service.js';

const LOCKED =
  "403 `account-locked` for seeded test accounts, which can't change their email or password.";
const WRONG_PASSWORD = '400 `current-password-wrong` when `currentPassword` is wrong.';

@ApiTags('account')
@Controller('account')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: "The logged-in user's account",
    description:
      'The user, any pending email change, and whether the email and password can be changed.',
  })
  @ZodResponse({ status: 200, type: AccountDetailsDto, description: 'The account.' })
  get(@CurrentUser() user: User) {
    return this.account.details(user);
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Change your name',
    description: 'The email address and password have their own endpoints; other fields are a 400.',
  })
  @ZodResponse({ status: 200, type: AccountDetailsDto, description: 'The updated account.' })
  update(@CurrentUser() user: User, @Body() body: UpdateAccountRequestDto) {
    return this.account.update(user, body);
  }

  @Put('password')
  @RateLimit('auth')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Change your password',
    description: `Ends every other session of the user; this one stays logged in. Emails the user a notice. ${WRONG_PASSWORD} ${LOCKED}`,
  })
  @ApiNoContentResponse({ description: 'The password is changed.' })
  async changePassword(
    @CurrentSession() session: AuthenticatedSession,
    @Body() body: ChangePasswordRequestDto,
  ): Promise<void> {
    await this.account.changePassword(session, body);
  }

  @Post('email-change')
  @RateLimit('auth', 'verificationResend')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Change your email address',
    description: `Emails a confirmation link (\`${CONFIRM_EMAIL_CHANGE_PATH}?token=…\` on the web app) to \`newEmail\` and replaces any earlier request, whose link stops working. The email address changes only when the link is opened (\`POST /account/email-change/confirm\`); until then the user keeps logging in with the current one. 400 \`validation-error\` when \`newEmail\` is the current address. ${WRONG_PASSWORD} 409 \`email-already-registered\` when another account uses \`newEmail\`. ${LOCKED} 503 when the email can't be sent.`,
  })
  @ZodResponse({
    status: 200,
    type: AccountDetailsDto,
    description: 'The account, with the pending change.',
  })
  requestEmailChange(@CurrentUser() user: User, @Body() body: RequestEmailChangeRequestDto) {
    return this.account.requestEmailChange(user, body);
  }

  @Delete('email-change')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Cancel a pending email change',
    description: 'Its link stops working. Succeeds without a pending change too.',
  })
  @ApiNoContentResponse({ description: 'No email change is pending.' })
  async cancelEmailChange(@CurrentUser() user: User): Promise<void> {
    await this.account.cancelEmailChange(user);
  }

  @Post('email-change/confirm')
  @Public()
  @RateLimit('auth')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Confirm an email change',
    description:
      "Takes the token from the link in the email-change email and makes its address the account's (verified) email. The old address gets a notice. Needs no session: the link may be opened in another browser. Using a link again succeeds without changes. 400 `verification-token-invalid` for an unknown token or one replaced by a newer request or cancelled; 400 `verification-token-expired` for an unused link past its expiry; 409 `email-already-registered` when another account took the address in the meantime.",
  })
  @ApiNoContentResponse({ description: 'The email address is changed.' })
  async confirmEmailChange(@Body() body: ConfirmEmailChangeRequestDto): Promise<void> {
    await this.account.confirmEmailChange(body.token);
  }
}
