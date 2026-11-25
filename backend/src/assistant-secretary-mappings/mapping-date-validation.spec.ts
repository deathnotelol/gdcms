import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateMappingDto } from './dto/create-mapping.dto/create-mapping.dto';
import { ReassignMappingDto } from './dto/reassign-mapping.dto/reassign-mapping.dto';

describe('assistant secretary mapping start_date DTO validation (F38)', () => {
  it('rejects malformed start_date on create', async () => {
    const dto = plainToInstance(CreateMappingDto, {
      user_id: 1,
      department_id: 2,
      reason: 'initial mapping',
      start_date: 'tomorrow',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'start_date')).toBe(true);
  });

  it('rejects malformed start_date on reassign', async () => {
    const dto = plainToInstance(ReassignMappingDto, {
      user_id: 1,
      target_department_id: 3,
      reason: 'reassignment',
      start_date: 'not-a-date',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'start_date')).toBe(true);
  });

  it('accepts a valid UTC start_date', async () => {
    const dto = plainToInstance(CreateMappingDto, {
      user_id: 1,
      department_id: 2,
      reason: 'initial mapping',
      start_date: '2026-11-23T09:30:00.000Z',
    });

    expect(await validate(dto)).toHaveLength(0);
  });
});
