import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { AssignUserDepartmentDto } from './dto/assign-user-department.dto/assign-user-department.dto';
import { TransferUserDepartmentDto } from './dto/transfer-user-department.dto/transfer-user-department.dto';

describe('department assignment start_date DTO validation (F38)', () => {
  it('rejects malformed start_date on assign', async () => {
    const dto = plainToInstance(AssignUserDepartmentDto, {
      user_id: 1,
      department_id: 2,
      reason: 'initial setup',
      start_date: 'tomorrow',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'start_date')).toBe(true);
  });

  it('rejects malformed start_date on transfer', async () => {
    const dto = plainToInstance(TransferUserDepartmentDto, {
      user_id: 1,
      target_department_id: 3,
      reason: 'transfer',
      start_date: 'not-a-date',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'start_date')).toBe(true);
  });

  it('accepts an omitted start_date', async () => {
    const dto = plainToInstance(AssignUserDepartmentDto, {
      user_id: 1,
      department_id: 2,
      reason: 'initial setup',
    });

    expect(await validate(dto)).toHaveLength(0);
  });
});
