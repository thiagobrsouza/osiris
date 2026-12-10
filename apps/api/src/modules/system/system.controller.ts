import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type Hello, SystemService } from './system.service';

@ApiTags('system')
@Controller('v1/hello')
export class SystemController {
  constructor(private readonly system: SystemService) {}

  @Get()
  hello(): Promise<Hello> {
    return this.system.hello();
  }
}
