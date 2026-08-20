import { Controller } from '../decorators/controller';
import { Injectable } from '../decorators/injectable';
import { Get, Post } from '../decorators/methods';
import { Body, Param, Query } from '../decorators/params';
import { CreateUserSchema, CreateUserDto } from '../dto/create-user.dto';
import { NotFoundError } from '../errors/not-found.error';
import { UsersService } from '../services/users.service';

@Injectable()
@Controller('users')
export class UsersController {
  constructor(public readonly usersService: UsersService) {}

  @Get(':id')
  getById(@Param('id') id: string) {
    if (id === 'missing') {
      throw new NotFoundError('User not found');
    }

    return {
      id,
      requestId: this.usersService.getRequestIdFromContext(),
    };
  }

  @Get()
  list(@Query('limit') limit: string) {
    return { limit: Number(limit) };
  }

  @Post()
  create(@Body(CreateUserSchema) dto: CreateUserDto) {
    const user = this.usersService.create(dto);
    return {
      user,
      validatedBy: 'zod',
    };
  }

  @Get('debug/boom')
  boom() {
    throw new Error('boom');
  }
}
