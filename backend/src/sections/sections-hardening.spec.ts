import { BadRequestException } from '@nestjs/common';

import { SectionsService, SectionActor } from './sections.service';

const ADMIN_ACTOR: SectionActor = {
  userId: 9,
  roleCode: 'system_administrator',
  departmentId: null,
};

describe('SectionsService department immutability (F37)', () => {
  const buildService = () =>
    new SectionsService({} as any, {} as any, {} as any, {} as any, {} as any);

  it('rejects attempts to move a Section to another Department', async () => {
    const service = buildService();

    await expect(
      service.update(
        1,
        {
          reason: 'attempted department move',
          department_id: 2,
        } as any,
        ADMIN_ACTOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('still allows metadata-only updates to be evaluated', async () => {
    const service = buildService();

    // No repository is touched for an empty update; the service should reject
    // it with its normal validation error rather than the immutability guard.
    await expect(
      service.update(1, { reason: 'no changes' }, ADMIN_ACTOR),
    ).rejects.toThrow(/at least one field/i);
  });
});
