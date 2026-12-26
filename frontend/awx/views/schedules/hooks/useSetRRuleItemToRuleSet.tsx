import { useCallback } from 'react';
import { RRule, RRuleSet } from 'rrule';
import { RuleListItemType } from '../types';
import { getOwnRuleOptions } from './ruleOptions';

export function useSetRRuleItemToRuleSet() {
  return useCallback((rules: RuleListItemType[], exceptions: RuleListItemType[] | []) => {
    const ruleset = new RRuleSet();

    rules.forEach((r, i) => {
      const { dtstart, tzid } = r.rule.origOptions;
      const own = getOwnRuleOptions(r.rule);
      if (i === 0) {
        ruleset.rrule(new RRule({ ...own, dtstart, tzid }));
      } else {
        ruleset.rrule(new RRule({ ...own }));
      }
    });
    if (exceptions.length) {
      exceptions?.forEach((r) => {
        ruleset.exrule(new RRule({ ...getOwnRuleOptions(r.rule) }));
      });
    }
    return ruleset;
  }, []);
}
