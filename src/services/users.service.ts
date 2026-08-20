import { requestContext } from '../context/request-context';
import { Injectable } from '../decorators/injectable';
import { CreateUserDto } from '../dto/create-user.dto';

@Injectable()
export class UsersService {
  readonly instanceId = Symbol('users-service');
  private callCount = 0;

  getCallCount(): number {
    return this.callCount;
  }

  getRequestIdFromContext(): string | undefined {
    return requestContext.getRequestId();
  }

  create(dto: CreateUserDto) {
    this.callCount += 1;
    return {
      id: this.callCount,
      name: dto.name,
      email: dto.email,
      requestId: requestContext.getRequestId(),
    };
  }
}
