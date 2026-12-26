import { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import { Schedule } from '../../../interfaces/Schedule';
import { ScheduleOriginal } from './scheduleValues';
import { usePostAccessories } from './useProcessSchedules';

/**
 * The credentials, labels and instance groups of a schedule: what the user adds is associated,
 * what the user takes away is disassociated, and what the template already has is left alone.
 */
const launchConfig = {
  ask_credential_on_launch: true,
  ask_labels_on_launch: true,
  ask_instance_groups_on_launch: true,
  defaults: {
    credentials: [{ id: 300, name: 'tplcred', credential_type: 1 }],
    labels: [{ id: 41, name: 'tpllabel' }],
    instance_groups: [{ id: 51, name: 'tplig' }],
  },
} as unknown as LaunchConfiguration;
const schedule = { id: 9 } as Schedule;
const original = {
  credentials: [{ id: 11, name: 'cred', credential_type: 5 }],
  labels: [{ id: 21, name: 'lab' }],
  instanceGroups: [{ id: 31, name: 'ig' }],
} as unknown as ScheduleOriginal;

let post: (
  payload: Parameters<ReturnType<typeof usePostAccessories>>[1],
  schedule?: Schedule
) => Promise<void>;
function Poster() {
  const postAccessories = usePostAccessories();
  post = (payload) => postAccessories(schedule, payload);
  return null;
}

describe('usePostAccessories', () => {
  let requests: string[];
  beforeEach(() => {
    requests = [];
    cy.intercept('GET', '/api/v2/**', { count: 0, results: [] });
    cy.intercept({ method: 'POST', url: '/api/v2/schedules/9/**' }, (req) => {
      requests.push(`${req.url.replace(/.*\/api\/v2/, '')} ${JSON.stringify(req.body)}`);
      req.reply({});
    });
    cy.mount(<Poster />);
  });

  it('adds a credential the user chose and keeps the credential of the template', () => {
    cy.then(() =>
      post({
        launch_config: launchConfig,
        credentials: [
          { id: 300, name: 'tplcred', credential_type: 1 },
          { id: 11, name: 'cred', credential_type: 5 },
          { id: 12, name: 'new', credential_type: 6 },
        ],
        original,
      })
    ).then(() => {
      expect(requests).to.deep.equal(['/schedules/9/credentials/ {"id":12}']);
    });
  });

  it('removes a credential, a label and an instance group the user took away', () => {
    cy.then(() =>
      post({
        launch_config: launchConfig,
        credentials: [{ id: 300, name: 'tplcred', credential_type: 1 }],
        labels: [{ id: 41, name: 'tpllabel' }],
        instance_groups: [{ id: 51, name: 'tplig' }] as never,
        original,
      })
    ).then(() => {
      expect(requests.sort()).to.deep.equal([
        '/schedules/9/credentials/ {"id":11,"disassociate":true}',
        '/schedules/9/instance_groups/ {"id":31,"disassociate":true}',
        '/schedules/9/labels/ {"id":21,"disassociate":true}',
      ]);
    });
  });

  it('adds a label and an instance group the user chose', () => {
    cy.then(() =>
      post({
        launch_config: launchConfig,
        labels: [
          { id: 41, name: 'tpllabel' },
          { id: 21, name: 'lab' },
          { id: 22, name: 'other' },
        ],
        instance_groups: [
          { id: 31, name: 'ig' },
          { id: 32, name: 'other' },
        ] as never,
        original,
      })
    ).then(() => {
      expect(requests.sort()).to.deep.equal([
        '/schedules/9/instance_groups/ {"id":32}',
        '/schedules/9/labels/ {"id":22}',
      ]);
    });
  });

  it('sends nothing when nothing changed', () => {
    cy.then(() =>
      post({
        launch_config: launchConfig,
        credentials: [
          { id: 300, name: 'tplcred', credential_type: 1 },
          { id: 11, name: 'cred', credential_type: 5 },
        ],
        labels: [
          { id: 41, name: 'tpllabel' },
          { id: 21, name: 'lab' },
        ],
        instance_groups: [{ id: 31, name: 'ig' }] as never,
        original,
      })
    ).then(() => {
      expect(requests).to.deep.equal([]);
    });
  });

  it('saves the credentials of a new schedule that differ from the template', () => {
    cy.then(() =>
      post({
        launch_config: launchConfig,
        credentials: [
          { id: 300, name: 'tplcred', credential_type: 1 },
          { id: 12, name: 'new', credential_type: 6 },
        ],
      })
    ).then(() => {
      expect(requests).to.deep.equal(['/schedules/9/credentials/ {"id":12}']);
    });
  });
});
