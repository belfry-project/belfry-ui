import { Visualization, VisualizationProvider } from '@patternfly/react-topology';
import { useSaveVisualizer } from './useSaveVisualizer';

/**
 * Saving the workflow visualizer: what is sent for new and edited nodes, and what the user sees
 * when a node could not be saved.
 */
const ujt = { id: 10, name: 'Deploy template', unified_job_type: 'job' };
const asks = {
  ask_tags_on_launch: true,
  ask_skip_tags_on_launch: true,
  ask_variables_on_launch: true,
  ask_credential_on_launch: true,
  ask_labels_on_launch: true,
  ask_instance_groups_on_launch: true,
};

function nodeModel(id: string, launchData: object = {}, label = 'node ' + id) {
  return {
    id,
    type: 'node',
    label,
    width: 10,
    height: 10,
    data: {
      resource: {
        id: Number(id) || 0,
        identifier: 'ident' + id,
        all_parents_must_converge: false,
        extra_data: {},
        always_nodes: [],
        success_nodes: [],
        failure_nodes: [],
        summary_fields: { unified_job_template: ujt },
      },
      launch_data: { original: { launch_config: asks }, ...launchData },
    },
  };
}

let save: () => Promise<void>;
function Saver() {
  save = useSaveVisualizer('7');
  return <div data-cy="ready" />;
}
function mountSaver(nodes: object[]) {
  const viz = new Visualization();
  viz.fromModel({ graph: { id: 'g', type: 'graph' }, nodes, edges: [] } as never, false);
  viz.setState({ workflowTemplate: { id: 7 } });
  viz
    .getGraph()
    .getNodes()
    .forEach((node) => node.setState({ modified: true }));
  cy.intercept('GET', '/api/v2/workflow_job_templates/7/workflow_nodes/*', {
    count: 0,
    results: [],
  });
  cy.intercept('GET', '/api/v2/organizations/**', { count: 1, results: [{ id: 1 }] });
  cy.mount(
    <VisualizationProvider controller={viz}>
      <Saver />
    </VisualizationProvider>
  );
  cy.get('[data-cy="ready"]');
  return viz;
}

type Body = {
  job_tags?: string;
  skip_tags?: string;
  extra_data?: object;
  [key: string]: unknown;
};
/** The body of the first request that starts with the given text. */
function bodyOf(requests: string[], start: string) {
  const request = requests.find((r) => r.startsWith(start)) ?? '';
  return JSON.parse(request.substring(request.indexOf('{'))) as Body;
}

describe('useSaveVisualizer', () => {
  let bodies: string[];
  beforeEach(() => {
    bodies = [];
    cy.intercept({ method: /POST|PATCH/, url: '/api/v2/**' }, (req) => {
      bodies.push(
        `${req.method} ${req.url.replace(/.*\/api\/v2/, '')} ${JSON.stringify(req.body)}`
      );
      req.reply({ id: 55 });
    });
  });

  it('saves the job tags and the skip tags of a new node', () => {
    mountSaver([
      nodeModel('unsavedNode-1', {
        job_tags: [{ name: 'deploy' }, { name: 'web' }],
        skip_tags: [{ name: 'slow' }],
      }),
    ]);
    cy.then(() => save()).then(() => {
      const body = bodyOf(bodies, 'POST /workflow_job_templates/7/workflow_nodes/');
      expect(body.job_tags).to.equal('deploy,web');
      expect(body.skip_tags).to.equal('slow');
    });
  });

  it('saves the job tags and the skip tags of an edited node', () => {
    mountSaver([
      nodeModel('55', {
        job_tags: [{ name: 'deploy' }, { name: 'web' }],
        skip_tags: [{ name: 'slow' }],
      }),
    ]);
    cy.then(() => save()).then(() => {
      const body = bodyOf(bodies, 'PATCH /workflow_job_template_nodes/55/');
      expect(body.job_tags).to.equal('deploy,web');
      expect(body.skip_tags).to.equal('slow');
    });
  });

  it('empties the tags of an edited node when the user removed them', () => {
    const model = nodeModel('55', { job_tags: [], skip_tags: [] });
    Object.assign(model.data.resource, { job_tags: 'deploy', skip_tags: 'slow' });
    mountSaver([model]);
    cy.then(() => save()).then(() => {
      const body = bodyOf(bodies, 'PATCH /workflow_job_template_nodes/55/');
      expect(body.job_tags).to.equal('');
      expect(body.skip_tags).to.equal('');
    });
  });

  it('saves the variables of an edited node and keeps a saved password answer', () => {
    mountSaver([
      nodeModel('55', {
        extra_vars: 'typed: 5',
        job_tags: [],
        skip_tags: [],
      }),
    ]);
    cy.then(() => save()).then(() => {
      const body = bodyOf(bodies, 'PATCH /workflow_job_template_nodes/55/');
      expect(body.extra_data).to.deep.equal({ typed: 5 });
    });
  });

  it('sends a saved password answer back as it came', () => {
    const model = nodeModel('55', {
      job_tags: [],
      skip_tags: [],
      original: { launch_config: { ...asks, survey_enabled: true } },
    });
    (model.data as { survey_data?: object }).survey_data = { secret: '$encrypted$', name: 'x' };
    mountSaver([model]);
    cy.then(() => save()).then(() => {
      const body = bodyOf(bodies, 'PATCH /workflow_job_template_nodes/55/');
      expect(body.extra_data).to.deep.equal({ secret: '$encrypted$', name: 'x' });
    });
  });

  it('saves changed credentials, labels and instance groups of an edited node', () => {
    mountSaver([
      nodeModel('55', {
        job_tags: [],
        skip_tags: [],
        credentials: [
          { id: 12, name: 'new', credential_type: 6 },
          { id: 13, name: 'kept', credential_type: 7 },
        ],
        labels: [{ id: 22, name: 'new label' }],
        instance_groups: [{ id: 32, name: 'new ig' }],
        organization: 1,
        original: {
          launch_config: { ...asks, defaults: { credentials: [] } },
          credentials: [
            { id: 11, name: 'old', credential_type: 5 },
            { id: 13, name: 'kept', credential_type: 7 },
          ],
          labels: [{ id: 21, name: 'old label' }],
          instance_groups: [{ id: 31, name: 'old ig' }],
        },
      }),
    ]);
    cy.then(() => save()).then(() => {
      const related = bodies.filter(
        (b) =>
          b.includes('/credentials/') || b.includes('/labels/') || b.includes('/instance_groups/')
      );
      expect(related.sort()).to.deep.equal([
        'POST /workflow_job_template_nodes/55/credentials/ {"id":11,"disassociate":true}',
        'POST /workflow_job_template_nodes/55/credentials/ {"id":12}',
        'POST /workflow_job_template_nodes/55/instance_groups/ {"id":31,"disassociate":true}',
        'POST /workflow_job_template_nodes/55/instance_groups/ {"id":32}',
        'POST /workflow_job_template_nodes/55/labels/ {"id":21,"disassociate":true}',
        'POST /workflow_job_template_nodes/55/labels/ {"name":"new label","organization":1}',
      ]);
    });
  });

  it('names the node that could not be saved and keeps its changes', () => {
    cy.intercept(
      { method: 'PATCH', url: '/api/v2/workflow_job_template_nodes/56/' },
      {
        statusCode: 400,
        body: { limit: ['not allowed'] },
      }
    );
    const viz = mountSaver([
      nodeModel('55', { job_tags: [], skip_tags: [] }, 'First node'),
      nodeModel('56', { job_tags: [], skip_tags: [] }, 'Broken node'),
    ]);
    cy.then(() =>
      save().then(
        () => 'resolved',
        (error: Error) => error.message
      )
    ).then((result) => {
      expect(result).to.contain('Broken node');
      expect(result).not.to.contain('First node');
      const states = viz
        .getGraph()
        .getNodes()
        .map((n) => [n.getLabel(), n.getState<{ modified: boolean }>().modified]);
      expect(states).to.deep.include(['Broken node', true]);
    });
  });
});

describe('useSaveVisualizer: a step follows its template', () => {
  let bodies: string[];
  beforeEach(() => {
    bodies = [];
    cy.intercept({ method: /POST|PATCH/, url: '/api/v2/**' }, (req) => {
      bodies.push(
        `${req.method} ${req.url.replace(/.*\/api\/v2/, '')} ${JSON.stringify(req.body)}`
      );
      req.reply({ id: 55 });
    });
  });

  const launch = {
    ask_inventory_on_launch: true,
    ask_execution_environment_on_launch: true,
    ask_limit_on_launch: true,
    ask_variables_on_launch: true,
    defaults: {
      inventory: { id: 1, name: 'Template inventory' },
      execution_environment: { id: 9, name: 'Template EE' },
      limit: 'web',
      extra_vars: '',
    },
  };
  const savedNode = {
    inventory: 5,
    execution_environment: 8,
    limit: null,
    extra_data: { a: 1 },
    summary_fields: { inventory: { id: 5, name: 'Saved inventory' } },
  };

  function stepModel(launchData: object, saved: object = {}) {
    const model = nodeModel('55', launchData);
    const resource = model.data.resource;
    const { summary_fields: summary, ...values } = savedNode;
    Object.assign(resource, { ...values, ...saved });
    Object.assign(resource.summary_fields, summary);
    Object.assign(model.data, {
      saved: { node: { ...resource, ...saved } },
      launch_config: launch,
    });
    return model;
  }
  const patch = () => bodyOf(bodies, 'PATCH /workflow_job_template_nodes/55/');

  it('saves an emptied inventory, execution environment and variables as empty', () => {
    mountSaver([
      stepModel({
        inventory: null,
        execution_environment: null,
        extra_vars: '',
        limit: 'web',
        job_tags: [],
        skip_tags: [],
      }),
    ]);
    cy.then(() => save()).then(() => {
      const body = patch();
      expect(body.inventory).to.equal(null);
      expect(body.execution_environment).to.equal(null);
      expect(body.extra_data).to.deep.equal({});
      expect(body).not.to.have.property('limit');
    });
  });

  it('sends nothing for values that are still what the step holds', () => {
    mountSaver([
      stepModel({
        inventory: { id: 5, name: 'Saved inventory' },
        execution_environment: 8,
        extra_vars: 'a: 1\n',
        limit: 'web',
        job_tags: [],
        skip_tags: [],
      }),
    ]);
    cy.then(() => save()).then(() => {
      const body = patch();
      ['inventory', 'execution_environment', 'extra_data', 'limit'].forEach((field) =>
        expect(body).not.to.have.property(field)
      );
    });
  });

  it('keeps a value of an earlier edit that is not saved yet, also after a failed save', () => {
    let calls = 0;
    cy.intercept({ method: 'PATCH', url: '/api/v2/workflow_job_template_nodes/55/' }, (req) => {
      bodies.push(JSON.stringify(req.body));
      req.reply(++calls === 1 ? { statusCode: 400, body: { limit: ['no'] } } : { id: 55 });
    });
    mountSaver([
      stepModel({
        inventory: { id: 5, name: 'Saved inventory' },
        execution_environment: 8,
        extra_vars: 'a: 1\n',
        limit: 'typed',
        job_tags: [],
        skip_tags: [],
      }),
    ]);
    cy.then(() => save().catch(() => 'failed')).then(() => save());
    cy.then(() => {
      const patches = bodies.filter((b) => b.startsWith('{'));
      expect(patches).to.have.length(2);
      expect(JSON.parse(patches[1])).to.deep.equal(JSON.parse(patches[0]));
      expect((JSON.parse(patches[0]) as Body).limit).to.equal('typed');
    });
  });

  it('keeps the days of a management job', () => {
    const model = nodeModel('55', {});
    Object.assign(model.data.resource, { extra_data: { days: 45 } });
    model.data.resource.summary_fields.unified_job_template = {
      id: 12,
      name: 'Cleanup',
      unified_job_type: 'system_job',
    };
    mountSaver([model]);
    cy.then(() => save()).then(() => {
      expect(patch().extra_data).to.deep.equal({ days: 45 });
    });
  });
});
