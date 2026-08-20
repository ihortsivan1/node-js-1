import { Controller } from '../decorators/controller';
import { Injectable } from '../decorators/injectable';
import { Get, Post } from '../decorators/methods';
import { Body, Param, Query } from '../decorators/params';
import { CreateUserDto } from '../dto/create-user.dto';
import { UsersService } from '../services/users.service';

@Injectable()
@Controller('users')
export class UsersController {
  constructor(public readonly usersService: UsersService) {}

  @Get(':id')
  getById(@Param('id') id: string) {
    return { id };
  }

  @Get()
  list(@Query('limit') limit: string) {
    return { limit: Number(limit) };
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    const user = this.usersService.create(dto);
    return {
      user,
      isDtoInstance: dto instanceof CreateUserDto,
      dtoType: dto.constructor.name,
    };
  }
}
