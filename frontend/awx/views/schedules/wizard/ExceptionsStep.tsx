import { Button } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { PageFormSection } from '../../../../../framework/PageForm/Utils/PageFormSection';
import { useEffect, useState } from 'react';
import { RuleForm } from '../components/RuleForm';
import { RulesList } from '../components/RulesList';
import { PlusCircleIcon } from '@patternfly/react-icons';
import { useFormContext } from 'react-hook-form';
import { RuleListItemType, ScheduleFormWizard } from '../types';
import { usePageWizard } from '../../../../../framework/PageWizard/PageWizardProvider';
import { useGet24HourTime } from '../hooks/useGet24HourTime';
import { setRuleStart } from '../hooks/ruleOptions';

export function ExceptionsStep() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState<boolean | number>(false);
  const { getValues, setValue } = useFormContext();
  const get24Hour = useGet24HourTime();
  const exceptions = getValues('exceptions') as RuleListItemType[];
  const hasExceptions = exceptions?.length > 0;
  const { setStepData, wizardData } = usePageWizard();
  const { rules, timezone } = wizardData as ScheduleFormWizard;

  useEffect(() => {
    setValue('rules', rules);
    const {
      startDateTime: { date, time },
    } = wizardData as ScheduleFormWizard;

    const { hour, minute } = get24Hour(time);
    const updatedExceptions = (exceptions || []).map(({ rule, id }) => ({
      rule: setRuleStart(rule, { date, hour, minute }, timezone),
      id,
    }));

    setValue('exceptions', updatedExceptions);
  }, [setStepData, setValue, exceptions, timezone, rules, wizardData, get24Hour]);

  return (
    <PageFormSection singleColumn>
      {!isOpen && hasExceptions && (
        <Button
          icon={<PlusCircleIcon />}
          onClick={() => {
            setIsOpen(true);
          }}
          variant="link"
        >
          {t('Add exception')}
        </Button>
      )}
      {isOpen && <RuleForm isOpen={isOpen} title={t('Define exceptions')} setIsOpen={setIsOpen} />}

      {(hasExceptions || (!isOpen && !hasExceptions)) && (
        <RulesList
          rules={exceptions}
          timezone={timezone}
          needsHeader
          ruleType="exception"
          setIsOpen={setIsOpen}
        />
      )}
    </PageFormSection>
  );
}
