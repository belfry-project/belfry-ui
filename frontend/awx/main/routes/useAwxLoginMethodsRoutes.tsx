import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { PageNavigationItem } from '../../../../framework';
import { LoginMethods } from '../../administration/login-methods/LoginMethods';
import {
  CreateLoginMethod,
  EditLoginMethod,
} from '../../administration/login-methods/LoginMethodForm';
import {
  CreateLoginMethodMap,
  EditLoginMethodMap,
} from '../../administration/login-methods/LoginMethodMapForm';
import { LoginMethodDetails } from '../../administration/login-methods/LoginMethodPage/LoginMethodDetails';
import { LoginMethodMappings } from '../../administration/login-methods/LoginMethodPage/LoginMethodMappings';
import { LoginMethodPage } from '../../administration/login-methods/LoginMethodPage/LoginMethodPage';
import { AwxRoute } from '../AwxRoutes';

export function useAwxLoginMethodsRoutes() {
  const { t } = useTranslation();
  return useMemo<PageNavigationItem>(
    () => ({
      id: AwxRoute.LoginMethods,
      label: t('Login methods'),
      path: 'login-methods',
      children: [
        {
          id: AwxRoute.LoginMethodPage,
          path: ':id/',
          element: <LoginMethodPage />,
          children: [
            {
              id: AwxRoute.LoginMethodDetails,
              path: 'details',
              element: <LoginMethodDetails />,
            },
            {
              id: AwxRoute.LoginMethodMappings,
              path: 'mappings',
              element: <LoginMethodMappings />,
            },
            { path: '', element: <Navigate to="details" replace /> },
          ],
        },
        { id: AwxRoute.EditLoginMethod, path: ':id/edit', element: <EditLoginMethod /> },
        {
          id: AwxRoute.CreateLoginMethodMap,
          path: ':id/mappings/create',
          element: <CreateLoginMethodMap />,
        },
        {
          id: AwxRoute.EditLoginMethodMap,
          path: ':id/mappings/:mapId/edit',
          element: <EditLoginMethodMap />,
        },
        { id: AwxRoute.CreateLoginMethod, path: 'create', element: <CreateLoginMethod /> },
        { path: '', element: <LoginMethods /> },
      ],
    }),
    [t]
  );
}
