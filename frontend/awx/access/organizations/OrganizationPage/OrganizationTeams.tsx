import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ITableColumn, PageTable, usePageNavigate } from '../../../../../framework';
import {
  useCreatedColumn,
  useDescriptionColumn,
  useModifiedColumn,
  useNameColumn,
} from '../../../../common/columns';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxView } from '../../../common/useAwxView';
import { Team } from '../../../interfaces/Team';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useTeamsFilters } from '../../teams/hooks/useTeamsFilters';

/** The teams that belong to an organization. Use the Teams page to create or change teams. */
export function OrganizationTeams() {
  const { t } = useTranslation();
  const { id = '' } = useParams<{ id: string }>();
  const pageNavigate = usePageNavigate();

  const nameColumnClick = useCallback(
    (team: Team) => pageNavigate(AwxRoute.TeamDetails, { params: { id: team.id } }),
    [pageNavigate]
  );
  const nameColumn = useNameColumn({ onClick: nameColumnClick });
  const descriptionColumn = useDescriptionColumn();
  const createdColumn = useCreatedColumn();
  const modifiedColumn = useModifiedColumn();
  const tableColumns = useMemo<ITableColumn<Team>[]>(
    () => [nameColumn, descriptionColumn, createdColumn, modifiedColumn],
    [nameColumn, descriptionColumn, createdColumn, modifiedColumn]
  );

  // Every team in this list has this organization, so filtering on it makes no sense.
  const allFilters = useTeamsFilters();
  const toolbarFilters = useMemo(
    () => allFilters.filter((filter) => filter.key !== 'organization'),
    [allFilters]
  );

  const view = useAwxView<Team>({
    url: awxAPI`/organizations/${id}/teams/`,
    toolbarFilters,
    tableColumns,
  });

  return (
    <PageTable<Team>
      id="awx-organization-teams-table"
      toolbarFilters={toolbarFilters}
      tableColumns={tableColumns}
      errorStateTitle={t('Error loading teams')}
      emptyStateTitle={t('No teams in this organization')}
      emptyStateDescription={t('Teams that are created in this organization are listed here.')}
      {...view}
      defaultSubtitle={t('Team')}
    />
  );
}
