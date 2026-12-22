import { SecurityRuleAction } from './security-event.enums';
import { SecurityEventRulesService } from './security-event-rules.service';

describe('SecurityEventRulesService effective filters', () => {
  it('filters using the latest immutable version action column', () => {
    const queryBuilder = { andWhere: jest.fn() };
    const service = Object.create(SecurityEventRulesService.prototype) as any;

    service.applyEffectiveRuleFilters(queryBuilder, {
      action: SecurityRuleAction.BLOCK,
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1);
    const [sql, parameters] = queryBuilder.andWhere.mock.calls[0];
    expect(sql).toContain('effectiveVersion.action = :effectiveFilter0');
    expect(sql).toContain('rule.action = :effectiveFilter0');
    expect(parameters).toEqual({ effectiveFilter0: SecurityRuleAction.BLOCK });
  });
});
