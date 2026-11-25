
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './department.entity/department.entity';

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
  ) { }

  async findAll(): Promise<Department[]> {
    return this.departmentRepository.find({
      where: { isActive: true },
      relations: ['users'],
      select: {
        id: true,
        name: true,
        code: true,
        unitType: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        users: {
          id: true,
          username: true,
          fullName: true,
          roleId: true,
          isActive: true,
        },
      },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Department | null> {
    return this.departmentRepository.findOne({
      where: { id, isActive: true },
    });
  }
}
