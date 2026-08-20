import { Injectable } from '../decorators/injectable';
import { CreateUserDto } from '../dto/create-user.dto';

@Injectable()
export class UsersService {
  readonly instanceId = Symbol('users-service');
  private callCount = 0;

  getCallCount(): number {
    return this.callCount;
  }

  create(dto: CreateUserDto) {
    this.callCount += 1;
    return {
      id: this.callCount,
      name: dto.name,
      email: dto.email,
    };
  }
}
