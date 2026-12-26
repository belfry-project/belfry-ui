import { DateTime } from 'luxon';
import { Options, RRule, datetime } from 'rrule';

/**
 * The options the user set in a rule. The hours, minutes and seconds that rrule fills in from the
 * start time are left out, so a rule follows its start time when that changes.
 */
export function getOwnRuleOptions(rule: RRule): Partial<Options> {
  const { dtstart, tzid, ...own } = rule.origOptions;
  void tzid;
  const isStartValue = (value: Options['byhour'] | undefined, expected: number) =>
    Array.isArray(value) && value.length === 1 && value[0] === expected;
  // Schedules saved by earlier versions contain the hour, minute and second of the start time
  // in every rule. Those are the start time, not a choice of the user.
  if (
    dtstart &&
    isStartValue(own.byhour, dtstart.getUTCHours()) &&
    isStartValue(own.byminute, dtstart.getUTCMinutes()) &&
    isStartValue(own.bysecond, dtstart.getUTCSeconds())
  ) {
    delete own.byhour;
    delete own.byminute;
    delete own.bysecond;
  }
  return own;
}

/** The same rule with a new start. A start that did not change keeps its exact value. */
export function setRuleStart(
  rule: RRule,
  start: { date: string; hour: number; minute: number },
  tzid: string
) {
  const date = DateTime.fromISO(start.date);
  const dtstart = datetime(date.year, date.month, date.day, start.hour, start.minute);
  const current = rule.origOptions.dtstart;
  const isSameMinute =
    current !== undefined &&
    current !== null &&
    Math.floor(current.getTime() / 60000) === Math.floor(dtstart.getTime() / 60000);
  return new RRule({
    ...getOwnRuleOptions(rule),
    tzid,
    dtstart: isSameMinute && current ? current : dtstart,
  });
}
