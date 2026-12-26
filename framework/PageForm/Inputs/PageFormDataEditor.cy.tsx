/* eslint-disable i18next/no-literal-string */
import jsyaml from 'js-yaml';
import { PageForm } from '../PageForm';
import { PageFormDataEditor } from './PageFormDataEditor';

interface ExtraVars {
  vars: string;
}

interface WithObject {
  data: object;
}

describe('PageFormDataEditor', () => {
  it('should handle yaml string', () => {
    const onSubmit = cy.stub().as('onSubmit');

    cy.mount(
      <PageForm<ExtraVars>
        onSubmit={onSubmit}
        onCancel={() => null}
        submitText="Submit"
        defaultValue={{ vars: 'abc: 123' }}
      >
        <PageFormDataEditor<ExtraVars> label="Editor" name="vars" format="yaml" />
      </PageForm>
    );

    cy.contains('button', 'YAML').click();
    cy.contains('abc: 123').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.have.been.calledWith', { vars: 'abc: 123' });

    onSubmit.resetHistory();

    cy.contains('button', 'JSON').click();
    cy.contains('"abc": 123').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.have.been.calledWith', { vars: 'abc: 123' });
  });

  it('should handle json string', () => {
    const onSubmit = cy.stub().as('onSubmit');

    cy.mount(
      <PageForm<ExtraVars>
        onSubmit={onSubmit}
        onCancel={() => null}
        submitText="Submit"
        defaultValue={{ vars: '{ "abc": 123 }' }}
      >
        <PageFormDataEditor<ExtraVars> label="Editor" name="vars" format="json" />
      </PageForm>
    );

    cy.contains('button', 'YAML').click();
    cy.contains('abc: 123').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.been.calledWith', { vars: '{ "abc": 123 }' });

    onSubmit.resetHistory();

    cy.contains('button', 'JSON').click();
    cy.contains('"abc": 123').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.been.calledWith', { vars: '{ "abc": 123 }' });
  });

  it('should handle object data', () => {
    const onSubmit = cy.stub().as('onSubmit');

    cy.mount(
      <PageForm<WithObject>
        onSubmit={onSubmit}
        onCancel={() => null}
        submitText="Submit"
        defaultValue={{ data: { def: 456 } }}
      >
        <PageFormDataEditor<WithObject> label="Editor" name="data" format="object" />
      </PageForm>
    );

    cy.contains('button', 'YAML').click();
    cy.contains('def: 456').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.been.calledWith', { data: { def: 456 } });

    onSubmit.resetHistory();

    cy.contains('button', 'JSON').click();
    cy.contains('"def": 456').should('be.visible');
    cy.contains('button', 'Submit').click();
    cy.get('@onSubmit').should('have.been.calledWith', { data: { def: 456 } });
  });

  it('should allow to upload a file', () => {
    const onSubmit = cy.stub().as('onSubmit');
    cy.mount(
      <PageForm<WithObject> onSubmit={onSubmit} onCancel={() => null} submitText="Submit">
        <PageFormDataEditor<WithObject> label="Editor" name="data" format="object" />
      </PageForm>
    );
    cy.fixture('extra_vars.yaml')
      .as('yamlFixture')
      .then((yaml: string) => {
        cy.get('input[type="file"]').selectFile('@yamlFixture', { force: true });
        cy.contains(yaml.split('\n')[0]).should('be.visible');
        cy.contains('button', 'Submit').click();
        cy.get('@onSubmit').should('have.been.calledWith', { data: jsyaml.load(yaml) });
      });
  });

  describe('keeps the text of the user', () => {
    const original = [
      '# comment to keep',
      'enable_feature: yes',
      'flag: on',
      'mode: 010',
      'version: 1.10',
      'big: 12345678901234567890',
      'day: 2024-01-05',
      'zip: "01234"',
      'empty:',
      'items: {a: 1, b: [1, 2]}',
    ].join('\n');

    function mountEditor(value: string, visibleText = 'mode: 010') {
      const onSubmit = cy.stub().as('onSubmit');
      cy.mount(
        <PageForm<ExtraVars>
          onSubmit={onSubmit}
          onCancel={() => null}
          submitText="Submit"
          defaultValue={{ vars: value }}
        >
          <PageFormDataEditor<ExtraVars> label="Editor" name="vars" format="yaml" />
        </PageForm>
      );
      cy.contains(visibleText).should('be.visible');
    }

    it('sends the text back exactly as it was when the user did not change it', () => {
      mountEditor(original);
      cy.wait(500);
      cy.contains('button', 'Submit').click();
      cy.get('@onSubmit').should('have.been.calledWith', { vars: original });
    });

    it('sends the text back as it was after the user looked at it as JSON', () => {
      mountEditor(original);
      cy.contains('button', 'JSON').click();
      cy.contains('"mode"').should('be.visible');
      cy.contains('button', 'YAML').click();
      cy.contains('mode: 010').should('be.visible');
      cy.wait(500);
      cy.contains('button', 'Submit').click();
      cy.get('@onSubmit').should('have.been.calledWith', { vars: original });
    });

    it('sends the text as the user typed it', () => {
      mountEditor('a: 1', 'a: 1');
      cy.get('.view-lines').click().type('{selectall}b: yes # as typed');
      cy.wait(500);
      cy.contains('button', 'Submit').click();
      cy.get('@onSubmit').should('have.been.calledWith', { vars: 'b: yes # as typed' });
    });
  });
});
