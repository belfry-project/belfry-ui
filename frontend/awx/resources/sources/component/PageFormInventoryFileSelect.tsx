import { ReactElement, ReactNode, useCallback, useRef } from 'react';
import { FieldPath, FieldValues, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PageFormAsyncSelect } from '../../../../../framework/PageForm/Inputs/PageFormAsyncSelect';
import { awxAPI } from '../../../common/api/awx-utils';
import { Project } from '../../../interfaces/Project';
import { requestGet } from '../../../../common/crud/Data';

// The text that older versions saved for the root of the project.
const OLD_ROOT_TEXT = '/ (project root)';

// More than the API lists, so the list is never replaced by a dialog.
const INVENTORY_FILE_LIMIT = 1000;

/** The path as the API wants it: relative to the project root, and empty for the root itself. */
export function normalizeInventoryFilePath(path: string | null | undefined): string {
  const trimmed = (path ?? '').trim();
  return trimmed === '/' || trimmed === OLD_ROOT_TEXT ? '' : trimmed;
}

/** An error message when the path is not inside the project, otherwise undefined. */
export function getInventoryFilePathError(path: string, message: string): string | undefined {
  if (path.startsWith('/') || path.split(/[\\/]/).includes('..')) return message;
  return undefined;
}

export function PageFormInventoryFileSelect<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: {
  watch: string;
  name: TFieldName;
  isRequired?: boolean;
  additionalControls?: ReactElement;
  labelHelp?: string | string[] | ReactNode;
}) {
  const { t } = useTranslation();
  const value = useWatch({ name: props.watch }) as Project;
  const projectId = value?.id?.toString() ?? '';
  const { formState } = useFormContext<TFieldValues>();

  // A saved value that is not changed must stay saveable, also when it is not allowed for a new value.
  const savedPath = useRef<unknown>(undefined);
  savedPath.current = (formState.defaultValues as Record<string, { name?: string } | undefined>)?.[
    props.name
  ]?.name;

  const query = useCallback(async () => {
    const response = projectId
      ? await requestGet<Array<string>>(awxAPI`/projects/${projectId}/inventories/`)
      : [];
    const newResponse = response.map((str) => ({
      name: str,
    }));
    return Promise.resolve({
      total: newResponse.length,
      // The root of the project is always a choice. It is saved as an empty path.
      values: [{ name: '' }, ...newResponse],
    });
  }, [projectId]);

  const createValue = useCallback((text: string) => {
    if (!text.trim()) return undefined;
    return { name: normalizeInventoryFilePath(text) };
  }, []);

  const validate = useCallback(
    (value: { name?: string | null }) => {
      const path = value?.name ?? '';
      if (path === savedPath.current) return undefined;
      return getInventoryFilePathError(
        path,
        t('Enter a path inside the project, relative to its root.')
      );
    },
    [t]
  );

  return (
    <PageFormAsyncSelect<TFieldValues>
      name={props.name}
      id="inventory"
      variant="typeahead"
      additionalControls={props.additionalControls}
      label={t('Inventory file')}
      query={query}
      valueToString={(value) => {
        const name = (value as { name?: string | null } | undefined)?.name;
        if (name === undefined || name === null) return '';
        return name === '' ? t('/ (project root)') : name;
      }}
      placeholder={t('Select or type an inventory file')}
      labelHelpTitle={t('Inventory file')}
      labelHelp={
        props.labelHelp ??
        t(
          'Choose a file or folder from the project, or type its path relative to the root of the project. The list shows the files that look like an inventory. It is refreshed each time the project syncs.'
        )
      }
      loadingPlaceholder={t('Loading inventories...')}
      loadingErrorText={t('Error loading inventories')}
      isRequired={props.isRequired}
      limit={INVENTORY_FILE_LIMIT}
      createValue={createValue}
      createText={t('Use')}
      validate={validate}
    />
  );
}
