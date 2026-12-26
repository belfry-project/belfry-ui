/* eslint-disable @typescript-eslint/no-explicit-any */
import { Button, InputGroup, InputGroupItem, Spinner } from '@patternfly/react-core';
import {
  Select,
  SelectOption,
  SelectOptionObject,
  SelectVariant,
} from '@patternfly/react-core/deprecated';
import { SearchIcon, SyncAltIcon } from '@patternfly/react-icons';
import { ReactElement, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, FieldPath, FieldValues, PathValue, useFormContext } from 'react-hook-form';
import { getID, useID } from '../../hooks/useID';
import { useFrameworkTranslations } from '../../useFrameworkTranslations';
import { PageFormGroup } from './PageFormGroup';
import { useRequiredValidationRule } from './validation-hooks';

export interface PageFormAsyncSelectProps<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  SelectionType = unknown,
> {
  id?: string;
  name: TFieldName;
  variant?: 'single' | 'typeahead' | 'typeaheadMulti';
  label: string;
  labelHelpTitle?: string;
  labelHelp?: string | string[] | ReactNode;
  placeholder: string;
  loadingPlaceholder: string;
  loadingErrorText: string;
  additionalControls?: ReactElement;
  query: (page: number) => Promise<{ total: number; values: SelectionType[] }>;
  valueToString: (value: SelectionType | undefined) => string;
  valueToDescription?: (value: SelectionType | undefined) => ReactNode;
  isRequired?: boolean;
  isReadOnly?: boolean;
  openSelectDialog?: (
    onSelect: (value: SelectionType | null) => void,
    defaultSelection?: SelectionType
  ) => void;
  limit: number;
  /** Lets the user type a value. Turns the text into a value, or returns undefined to ignore it. */
  createValue?: (text: string) => SelectionType | undefined;
  /** The start of the line that offers the typed text, for example: Use "text". */
  createText?: string;
  /** Returns an error message for a value that is not allowed. */
  validate?: (value: SelectionType) => string | undefined;
}

/** @deprecated Use PageFormAsyncSingleSelect or PageFormAsyncMultiSelect instead. */
export function PageFormAsyncSelect<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  SelectionType = any,
>(props: PageFormAsyncSelectProps<TFieldValues, TFieldName, SelectionType>) {
  const {
    isRequired,
    label,
    loadingErrorText,
    loadingPlaceholder,
    name,
    openSelectDialog,
    placeholder,
    query,
    valueToString,
    valueToDescription,
    labelHelp,
    labelHelpTitle,
    additionalControls,
  } = props;
  const id = useID(props);

  const {
    control,
    setValue,
    getValues,
    formState: { isSubmitting },
  } = useFormContext<TFieldValues>();

  const [loadingError, setLoadingError] = useState<Error>();

  const [frameworkTranslations] = useFrameworkTranslations();

  // a reference, so a field that becomes optional is not loaded again and emptied
  const required = useRef(isRequired);
  required.current = isRequired;

  const queryHandler = useCallback(
    (page: number) => {
      setValue(name, undefined as PathValue<TFieldValues, TFieldName>);
      setLoadingError(undefined);
      return query(page)
        .then((result) => {
          // The only choice is filled in when the field must have a value and has none. An optional field
          // stays empty: the user would save a value without having chosen it.
          if (
            required.current &&
            result.total === 1 &&
            result.values.length === 1 &&
            !getValues(name)
          ) {
            setValue(name, result.values[0] as PathValue<TFieldValues, TFieldName>);
          }
          return result;
        })
        .catch((err) => {
          err instanceof Error
            ? setLoadingError(err)
            : setLoadingError(new Error(frameworkTranslations.unknownError));
          return { total: 0, values: [] };
        });
    },
    [frameworkTranslations.unknownError, getValues, name, query, setValue]
  );
  const requiredRule = useRequiredValidationRule(props.label, props.isRequired);
  const { validate } = props;
  const validateRule = useMemo(
    () =>
      validate
        ? (value: unknown) => (value ? validate(value as SelectionType) ?? true : true)
        : undefined,
    [validate]
  );

  return (
    <Controller<TFieldValues, TFieldName>
      name={name}
      control={control}
      shouldUnregister
      render={({ field: { onChange, value }, fieldState: { error } }) => {
        return (
          <PageFormGroup
            fieldId={id}
            label={label}
            labelHelp={labelHelp}
            labelHelpTitle={labelHelpTitle ?? label}
            helperTextInvalid={loadingError ? loadingErrorText : error?.message}
            isRequired={isRequired}
            additionalControls={additionalControls}
          >
            <AsyncSelect<SelectionType>
              id={id}
              variant={props.variant}
              query={queryHandler}
              valueToString={valueToString}
              valueToDescription={valueToDescription}
              placeholder={placeholder}
              loadingPlaceholder={loadingPlaceholder}
              value={value}
              onSelect={onChange}
              isReadOnly={props.isReadOnly || isSubmitting}
              validated={loadingError?.message || error?.message ? 'error' : undefined}
              isRequired={isRequired}
              limit={props.limit}
              createValue={props.createValue}
              createText={props.createText}
              openSelectDialog={openSelectDialog}
              loadingError={!!loadingError}
              labeledBy={`${name}-form-group`}
            />
          </PageFormGroup>
        );
      }}
      rules={{ required: requiredRule, validate: validateRule }}
    />
  );
}

export interface AsyncSelectProps<SelectionType> {
  id?: string;
  value: SelectionType | undefined;
  valueToString: (value: SelectionType | undefined) => string;
  valueToDescription?: (value: SelectionType | undefined) => ReactNode;
  onSelect: (value: SelectionType | null) => void;
  query: (pageSize: number) => Promise<{ total: number; values: SelectionType[] }>;
  placeholder: string;
  variant?: 'single' | 'typeahead' | 'typeaheadMulti';
  loadingPlaceholder: string;
  labeledBy?: string;
  isReadOnly?: boolean;
  helperTextInvalid?: string;
  validated?: 'success' | 'warning' | 'error' | 'default';
  showRefreshButton?: boolean;
  isRequired?: boolean;
  limit: number;
  createValue?: (text: string) => SelectionType | undefined;
  createText?: string;
  loadingError?: boolean;
  openSelectDialog?: (
    onSelect: (value: SelectionType | null) => void,
    defaultSelection?: SelectionType
  ) => void;
}

export function AsyncSelect<SelectionType>(props: AsyncSelectProps<SelectionType>) {
  const {
    id,
    isReadOnly,
    labeledBy,
    loadingError,
    loadingPlaceholder,
    onSelect,
    placeholder,
    query,
    validated,
    variant,
  } = props;

  const [open, setOpen] = useState(false);

  const [valueToString] = useState(() => props.valueToString);
  const [valueToDescription] = useState(() => props.valueToDescription);

  const value = useMemo(() => {
    if (!props.value) return undefined;
    return new AsyncSelectSelectOptionObject(props.value, valueToString);
  }, [props.value, valueToString]);

  const mayFillIn = useRef(false);
  mayFillIn.current = !!props.isRequired && !props.value;

  const [options, setOptions] = useState<SelectOptionObject[] | null>(null);
  const [useSelectDialog, setUseSelectDialog] = useState(false);

  const [frameworkTranslations] = useFrameworkTranslations();

  const typedText = useRef('');
  // A typed text that is not a part of any choice can only be a new value, so it is kept when the user
  // leaves the field without confirming it.
  const keepTypedText = () => {
    const text = typedText.current.trim();
    typedText.current = '';
    if (!text || !props.createValue) return;
    if (options?.some((o) => o.toString().toLowerCase().includes(text.toLowerCase()))) return;
    const created = props.createValue(text);
    if (created !== undefined) onSelect(created);
  };

  const [loading, setLoading] = useState(false);
  const reload = useCallback(() => {
    setLoading((loading) => {
      if (loading) return loading;
      setOptions([]);
      query(props.limit)
        .then((result) => {
          if (result.total === 1 && result.values.length === 1 && mayFillIn.current) {
            onSelect(result.values[0]);
          }
          if (result.total > props.limit) {
            setUseSelectDialog(true);
            setOptions([]);
          } else {
            setUseSelectDialog(false);
            setOptions(
              result.values.map((value) => new AsyncSelectSelectOptionObject(value, valueToString))
            );
          }
        })
        .catch(() => null)
        .finally(() => setLoading(false));
      return true;
    });
  }, [onSelect, props.limit, query, valueToString]);

  useEffect(reload, [reload]);

  const onFilter = useCallback(
    (_: unknown, filterValue: string) =>
      (options ?? [])
        .filter((option) => {
          if (!filterValue) return true;
          if (option) {
            return option.toString().toLowerCase().indexOf(filterValue.toLowerCase()) !== -1;
          }
          return false;
        })
        .map((option) => {
          const optionId = getID(option.toString());
          return (
            <SelectOption
              key={option.toString()}
              value={option}
              description={
                'option' in option && option.option
                  ? valueToDescription?.(option.option as SelectionType)
                  : undefined
              }
              data-cy={optionId}
            >
              {option.toString()}
            </SelectOption>
          );
        }),
    [options, valueToDescription]
  );
  return (
    <InputGroup>
      <InputGroupItem isFill>
        <Select
          toggleId={id}
          ouiaId="menu-select"
          aria-labelledby={labeledBy}
          variant={variant ? SelectVariant[`${variant}`] : SelectVariant.single}
          hasPlaceholderStyle
          placeholderText={
            loadingError
              ? frameworkTranslations.clickToRefresh
              : loadingPlaceholder
                ? loading
                  ? loadingPlaceholder
                  : placeholder
                : placeholder
          }
          typeAheadAriaLabel={placeholder}
          data-cy="dropdown-menu"
          selections={value}
          onTypeaheadInputChanged={(text) => {
            typedText.current = text;
          }}
          onSelect={(_, value) => {
            typedText.current = '';
            if (typeof value === 'object' && 'option' in value && value.option) {
              onSelect(value.option as SelectionType);
              setOpen(false);
            } else if (typeof value === 'string' && props.createValue) {
              // The text the user typed.
              const created = props.createValue(value);
              if (created !== undefined) {
                onSelect(created);
                setOpen(false);
              }
            }
          }}
          onClear={value && !props.isRequired ? () => onSelect(null) : undefined}
          isOpen={open}
          onToggle={(event, open) => {
            if (!open) {
              if (event instanceof KeyboardEvent && event.key === 'Escape') typedText.current = '';
              keepTypedText();
            }
            if (loadingError) {
              reload();
              return;
            }
            if (open) {
              if (useSelectDialog && props.openSelectDialog) {
                props.openSelectDialog(onSelect, props.value);
              } else {
                setOpen(true);
              }
            } else {
              setOpen(false);
            }
          }}
          toggleIndicator={
            loading ? (
              <Spinner
                size="md"
                style={{ margin: -1, marginBottom: -3 }}
                data-cy="loading-spinner"
              />
            ) : loadingError ? (
              <SyncAltIcon />
            ) : useSelectDialog ? (
              <SearchIcon data-cy="lookup-button" />
            ) : undefined
          }
          validated={validated}
          isDisabled={options === null || loading || isReadOnly}
          onFilter={onFilter}
          isCreatable={!!props.createValue}
          createText={props.createText}
          hasInlineFilter={options !== null && options.length > 10}
          menuAppendTo="parent"
          maxHeight={'45vh'}
          footer={
            props.openSelectDialog ? (
              <Button
                data-cy="browse-button"
                variant="link"
                onClick={() => {
                  setOpen(false);
                  props.openSelectDialog?.(onSelect, props.value);
                }}
              >
                Browse
              </Button>
            ) : undefined
          }
        >
          {(options ?? []).map((option) => (
            <SelectOption
              key={option.toString()}
              value={option}
              description={
                'option' in option && option.option
                  ? valueToDescription?.(option.option as SelectionType)
                  : undefined
              }
            >
              {option.toString()}
            </SelectOption>
          ))}
        </Select>
      </InputGroupItem>

      {props.showRefreshButton && loading === false ? (
        <Button variant="control" onClick={reload}>
          <SyncAltIcon />
        </Button>
      ) : (
        <></>
      )}
      {props.showRefreshButton && loading === true ? (
        <Button variant="control" isDisabled>
          <Spinner size="md" style={{ margin: -1, marginBottom: -3 }} />
        </Button>
      ) : (
        <></>
      )}
    </InputGroup>
  );
}

class AsyncSelectSelectOptionObject<SelectionType> implements SelectOptionObject {
  constructor(
    public option: SelectionType,
    private asString: (option: SelectionType) => string
  ) {}

  toString() {
    return this.asString(this.option);
  }

  compareTo(selectOption: AsyncSelectSelectOptionObject<SelectionType>) {
    return this.toString() === selectOption.toString();
  }
}
