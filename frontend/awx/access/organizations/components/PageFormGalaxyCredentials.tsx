import { Button, Flex, FlexItem } from '@patternfly/react-core';
import { AngleDownIcon, AngleUpIcon } from '@patternfly/react-icons';
import { useCallback } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PageFormGroup } from '../../../../../framework/PageForm/Inputs/PageFormGroup';
import { PageFormCredentialSelect } from '../../credentials/components/PageFormCredentialSelect';
import { Credential } from '../../../interfaces/Credential';

type GalaxyCredentialsFormValues = { galaxy_credentials?: Credential[] };

/**
 * Form input to select the galaxy credentials of an organization and to put them in order.
 * The first credential is used first when collections are downloaded.
 */
export function PageFormGalaxyCredentials() {
  const { t } = useTranslation();
  const { setValue } = useFormContext<GalaxyCredentialsFormValues>();
  const credentials = useWatch<GalaxyCredentialsFormValues, 'galaxy_credentials'>({
    name: 'galaxy_credentials',
  });

  const move = useCallback(
    (index: number, offset: number) => {
      const moved = [...(credentials ?? [])];
      const target = index + offset;
      if (target < 0 || target >= moved.length) return;
      [moved[index], moved[target]] = [moved[target], moved[index]];
      setValue('galaxy_credentials', moved, { shouldDirty: true });
    },
    [credentials, setValue]
  );

  return (
    <>
      <PageFormCredentialSelect<GalaxyCredentialsFormValues>
        name="galaxy_credentials"
        id="galaxy-credentials"
        label={t('Galaxy credentials')}
        placeholder={t('Select galaxy credentials')}
        labelHelp={t(
          'Select the credentials for sync of collections and roles from Ansible Galaxy or Automation Hub. The order of this list is the order in which they are used.'
        )}
        isMultiple
        allowDuplicateCredentialTypes
        queryParams={{ credential_type__kind: 'galaxy' }}
      />
      {credentials && credentials.length > 1 ? (
        <PageFormGroup fieldId="galaxy-credentials-order" label={t('Order of galaxy credentials')}>
          <ol id="galaxy-credentials-order" style={{ margin: 0, paddingLeft: 24 }}>
            {credentials.map((credential, index) => (
              <li key={credential.id} data-cy={`galaxy-credential-${credential.id}`}>
                <Flex alignItems={{ default: 'alignItemsCenter' }}>
                  <FlexItem>{credential.name}</FlexItem>
                  <FlexItem>
                    <Button
                      variant="plain"
                      aria-label={t('Move {{name}} up', { name: credential.name })}
                      isDisabled={index === 0}
                      onClick={() => move(index, -1)}
                      icon={<AngleUpIcon />}
                    />
                    <Button
                      variant="plain"
                      aria-label={t('Move {{name}} down', { name: credential.name })}
                      isDisabled={index === credentials.length - 1}
                      onClick={() => move(index, 1)}
                      icon={<AngleDownIcon />}
                    />
                  </FlexItem>
                </Flex>
              </li>
            ))}
          </ol>
        </PageFormGroup>
      ) : null}
    </>
  );
}
