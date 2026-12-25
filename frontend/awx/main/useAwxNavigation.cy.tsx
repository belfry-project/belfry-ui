import { PageNavigationItem } from '../../../framework/PageNavigation/PageNavigationItem';
import { useAwxNavigation } from './useAwxNavigation';

function labelsOf(items: PageNavigationItem[]): string[] {
  const labels: string[] = [];
  for (const item of items) {
    if ('label' in item && item.label) labels.push(item.label);
    if ('children' in item && item.children) labels.push(...labelsOf(item.children));
  }
  return labels;
}

function NavigationLabels() {
  const labels = labelsOf(useAwxNavigation());
  return (
    <ul>
      {labels.map((label) => (
        <li key={label} data-cy="nav-label">
          {label}
        </li>
      ))}
    </ul>
  );
}

describe('useAwxNavigation', () => {
  it('has the analytics pages that work without a Red Hat subscription', () => {
    cy.mount(<NavigationLabels />);
    cy.contains('[data-cy="nav-label"]', /^Analytics$/).should('exist');
    cy.contains('[data-cy="nav-label"]', /^Host Metrics$/).should('exist');
    cy.contains('[data-cy="nav-label"]', /^Subscription Usage$/).should('exist');
  });

  it('does not have the Automation Calculator, which needs Red Hat Automation Analytics', () => {
    cy.mount(<NavigationLabels />);
    cy.contains('[data-cy="nav-label"]', /^Analytics$/).should('exist');
    cy.contains('[data-cy="nav-label"]', 'Automation Calculator').should('not.exist');
  });
});
