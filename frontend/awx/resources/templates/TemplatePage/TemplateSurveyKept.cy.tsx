import { TemplateSurveyForm } from './TemplateSurveyForm';

/**
 * A survey question that is saved without changes keeps its minimum, maximum and default answer,
 * also when the default answer is 0. The minimum and maximum start over when the answer type changes.
 */
type Question = Record<string, unknown>;
const spec: Question[] = [
  {
    question_name: 'T',
    question_description: 'td',
    variable: 'q_text',
    type: 'text',
    required: true,
    min: 3,
    max: 20,
    default: 'abc',
    choices: '',
  },
  {
    question_name: 'TA',
    question_description: '',
    variable: 'q_area',
    type: 'textarea',
    required: false,
    min: 2,
    max: 500,
    default: 'l1\nl2',
    choices: '',
  },
  {
    question_name: 'I',
    question_description: '',
    variable: 'q_int',
    type: 'integer',
    required: true,
    min: 0,
    max: 100,
    default: 0,
    choices: '',
  },
  {
    question_name: 'I2',
    question_description: '',
    variable: 'q_int10',
    type: 'integer',
    required: true,
    min: 5,
    max: 100,
    default: 10,
    choices: '',
  },
  {
    question_name: 'F0',
    question_description: '',
    variable: 'q_float0',
    type: 'float',
    required: false,
    min: 0,
    max: 9.5,
    default: 0,
    choices: '',
  },
  {
    question_name: 'IZ',
    question_description: '',
    variable: 'q_zero_max',
    type: 'integer',
    required: false,
    min: -5,
    max: 0,
    default: 0,
    choices: '',
  },
  {
    question_name: 'MC',
    question_description: '',
    variable: 'q_mc',
    type: 'multiplechoice',
    required: true,
    min: null,
    max: null,
    default: 'b',
    choices: ['a', 'b', 'c'],
  },
];

function mountQuestion(variable: string) {
  const bodies: { spec: Question[] }[] = [];
  cy.intercept('GET', '/api/v2/job_templates/7/survey_spec/', {
    name: 'S',
    description: 'D',
    spec,
  });
  cy.intercept('POST', '/api/v2/job_templates/7/survey_spec/', (req) => {
    bodies.push(req.body as { spec: Question[] });
    req.reply({});
  });
  cy.mount(
    <TemplateSurveyForm mode="edit" resourceType="job_templates" questionVariable={variable} />,
    { path: '/:id', initialEntries: ['/7'] }
  );
  cy.contains('Save survey question').should('be.visible');
  cy.wait(1000);
  return bodies;
}

describe('survey question without changes', () => {
  spec.forEach((original) => {
    it(`keeps minimum, maximum and default of ${original.variable as string}`, () => {
      const bodies = mountQuestion(original.variable as string);
      cy.contains('Save survey question').click();
      cy.wrap(bodies).should('have.length', 1);
      cy.then(() => {
        const sent = bodies[0].spec.find((q) => q.variable === original.variable) as Question;
        expect({ min: sent.min, max: sent.max, default: sent.default }).to.deep.equal({
          min: original.min,
          max: original.max,
          default: original.default,
        });
      });
    });
  });

  it('starts the minimum and maximum over when the answer type changes', () => {
    const bodies = mountQuestion('q_int');
    cy.selectDropdownOptionByResourceName('type', 'Text');
    cy.contains('Save survey question').click();
    cy.wrap(bodies).should('have.length', 1);
    cy.then(() => {
      const sent = bodies[0].spec.find((q) => q.variable === 'q_int') as Question;
      expect({ type: sent.type, min: sent.min, max: sent.max }).to.deep.equal({
        type: 'text',
        min: 0,
        max: 1024,
      });
    });
  });
});
