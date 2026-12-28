import { expect } from 'chai';
import { mock } from 'node:test';
import { pool, transaction } from '../../src/config/db.js';
import Note from '../../src/models/Note.js';
import service from '../../src/services/noteService.js';
import controller from '../../src/controllers/noteController.js';
import { handleError } from '../../src/middleware/errors.js';

describe('Notes unit tests', () => {
  afterEach(() => mock.restoreAll());

  describe('service', () => {
    it('trims titles but preserves whitespace and ignores supplied ownership', async () => {
      const create = mock.method(Note, 'create', async () => ({ id: '1' }));
      await service.save('owner', { userId: 'other', title: ' Test ', content: '  code\n' });
      expect(create.mock.calls[0].arguments).to.deep.equal(['owner', { title: 'Test', content: '  code\n' }]);
    });

    it('accepts the maximum title and content lengths on update', async () => {
      const update = mock.method(Note, 'update', async () => ({}));
      const body = { title: 'a'.repeat(255), content: 'b'.repeat(50000), updatedAt: new Date().toISOString() };
      await service.save('owner', body, '5');
      expect(update.mock.calls[0].arguments).to.deep.equal(['owner', '5', body]);
    });

    it('ignores hidden markup in rich notes and preserves literal tags in plain notes', async () => {
      const create = mock.method(Note, 'create', async () => ({}));
      const prefix = '<!--noteflow:rich-v1-->';
      const html = '<style>body{}</style><p><br></p>';
      expect(() => service.save('owner', { content: prefix + html })).to.throw(service.InvalidNote);
      await service.save('owner', { content: html });
      await service.save('owner', { content: prefix + '<p>Visible</p>' });
      expect(create.mock.callCount()).to.equal(2);
    });

    it('rejects blank, oversized and malformed notes before writing', () => {
      const create = mock.method(Note, 'create', () => {});
      for (const body of [null, { title: '  ' }, { content: [] }, { title: 'a'.repeat(256) }]) {
        expect(() => service.save('owner', body)).to.throw(service.InvalidNote);
      }
      expect(create.mock.callCount()).to.equal(0);
    });
  });

  describe('controller', () => {
    const req = { userId: 'owner', params: { id: '5' }, log: { info() {} } };

    it('returns only the result for the authenticated user', async () => {
      const note = { id: '5', title: 'Private' };
      const find = mock.method(service, 'find', async () => note);
      const json = mock.fn();
      await controller.get(req, { json });
      expect(find.mock.calls[0].arguments).to.deep.equal(['owner', '5']);
      expect(json.mock.calls[0].arguments[0]).to.deep.equal({ success: true, note });
    });

    it('handles missing and inaccessible notes identically', async () => {
      for (const action of ['get', 'save', 'remove']) {
        mock.method(service, action === 'get' ? 'find' : action, async () => undefined);
        const error = await controller[action](req, {}).catch(reason => reason);
        expect(error.status).to.equal(404);
        expect(error.message).to.equal('Note not found.');
      }
    });

    it('reports temporary database outages without disclosing connection details', () => {
      const json = mock.fn();
      const res = { status: mock.fn(() => res), json };
      const error = Object.assign(new Error('internal host'), { code: 'ECONNREFUSED' });
      handleError(error, { log: { error() {} } }, res);
      expect(res.status.mock.calls[0].arguments[0]).to.equal(503);
      expect(json.mock.calls[0].arguments[0].message).not.to.include('internal host');
    });
  });

  describe('data access', () => {
    it('binds owner and unsigned note IDs without converting them to JavaScript numbers', async () => {
      const id = '18446744073709551615';
      const execute = mock.fn(async () => [[{ id }]]);
      const result = await Note.find('owner', id, { execute });
      expect(execute.mock.calls[0].arguments[1]).to.deep.equal(['owner', id]);
      expect(result.id).to.equal(id);
    });

    it('rolls back failed writes and releases the pooled connection', async () => {
      const calls = [];
      const connection = {
        beginTransaction() { calls.push('begin'); },
        rollback() { calls.push('rollback'); },
        release() { calls.push('release'); },
      };
      mock.method(pool, 'getConnection', async () => connection);
      const failure = new Error('write failed');
      const result = await transaction(async () => { throw failure; }).catch(error => error);
      expect(result).to.equal(failure);
      expect(calls).to.deep.equal(['begin', 'rollback', 'release']);
    });
  });
});
