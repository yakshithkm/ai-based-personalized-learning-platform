const { updateProfile } = require('../../src/controllers/authController');

const run = async (body) => {
  const req = {
    body,
    user: { _id: 'u1', name: 'Old', email: 'a@b.com', targetExam: 'JEE', tier: 'FREE', save: jest.fn() },
  };
  const res = { status: jest.fn(), json: jest.fn() };
  const next = jest.fn();
  await updateProfile(req, res, next);
  return { req, res, next };
};

describe('updateProfile', () => {
  it('trims and saves allowed fields, ignoring protected ones', async () => {
    const { req } = await run({ name: '  New  ', targetExam: 'NEET', email: 'x@y.com', tier: 'PREMIUM', isAdmin: true });
    expect(req.user).toMatchObject({ name: 'New', targetExam: 'NEET', email: 'a@b.com', tier: 'FREE' });
    expect(req.user.isAdmin).toBeUndefined();
    expect(req.user.save).toHaveBeenCalled();
  });

  it.each([{ name: '   ' }, { name: 'x'.repeat(81) }, { targetExam: 'SAT' }, { preferredLanguage: 'fr' }, {}])(
    'rejects %j',
    async (body) => {
      const { req, res, next } = await run(body);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(next).toHaveBeenCalled();
      expect(req.user.save).not.toHaveBeenCalled();
    }
  );
});