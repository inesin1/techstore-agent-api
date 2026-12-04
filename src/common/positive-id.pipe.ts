import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class PositiveIdPipe implements PipeTransform<string, number> {
  /** Convert a canonical decimal ID to a positive safe integer. */
  transform(value: string): number {
    const id = Number(value);
    if (!/^[1-9]\d{0,15}$/.test(value) || !Number.isSafeInteger(id)) {
      throw new BadRequestException();
    }
    return id;
  }
}
