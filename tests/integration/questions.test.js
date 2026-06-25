import { beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import './../../tests/setup.js';

import app from '../../src/app.js';
import User from '../../src/models/User.js';
import Tag from '../../src/models/Tag.js';
import Question from '../../src/models/Question.js';
import Answer from '../../src/models/Answer.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const createUser = async (overrides = {}) =>
  User.create({
    name: 'User',
    email: `api-${new mongoose.Types.ObjectId()}@mail.com`,
    password: 'hashed_password',
    isAdmin: false,
    ...overrides,
  });

const authHeaderFor = (user) => {
  const token = jwt.sign(
    { id: user._id, isAdmin: user.isAdmin },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
  return `Bearer ${token}`;
};

const createTag = async (name) => Tag.create({ name });

const createQuestion = async (overrides = {}) => {
  const author = overrides.author ?? (await createUser())._id;
  return Question.create({
    title: 'Question title',
    description: 'Question description',
    tags: overrides.tags ?? [],
    author,
    ...overrides,
  });
};

const createAnswer = async (overrides = {}) => {
  const author = overrides.author ?? (await createUser())._id;
  const questionId = overrides.questionId ?? (await createQuestion())._id;
  return Answer.create({
    questionId,
    answerText: 'Integration answer',
    author,
    ...overrides,
  });
};

beforeEach(async () => {
  await Promise.all([
    Answer.deleteMany({}),
    Question.deleteMany({}),
    Tag.deleteMany({}),
    User.deleteMany({}),
  ]);
});

describe('GET /api/questions', () => {
  it('returns all questions', async () => {
    const user = await createUser();
    const tag = await createTag('js');
    await createQuestion({ author: user._id, tags: [tag._id] });

    const res = await request(app).get('/api/questions');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(1);
  });

  it('includes answerCount for each question', async () => {
    const user = await createUser();
    const q = await createQuestion({ author: user._id });
    await createAnswer({ questionId: q._id, author: user._id });

    const res = await request(app).get('/api/questions');

    expect(res.status).toBe(200);
    expect(res.body.data[0].answerCount).toBe(1);
  });

  it('returns 404 when there are no questions', async () => {
    const res = await request(app).get('/api/questions');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/questions/:id', () => {
  it('returns a question by id', async () => {
    const user = await createUser();
    const question = await createQuestion({ author: user._id });

    const res = await request(app).get(`/api/questions/${question._id}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data._id).toBe(String(question._id));
  });

  it('increments views after fetch', async () => {
    const question = await createQuestion();

    await request(app).get(`/api/questions/${question._id}`);
    const updated = await Question.findById(question._id);

    expect(updated.views).toBe(1);
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app).get(`/api/questions/${new mongoose.Types.ObjectId()}`);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/questions/:questionId/answers', () => {
  it('returns answers for a question', async () => {
    const user = await createUser();
    const question = await createQuestion({ author: user._id });
    await createAnswer({ questionId: question._id, author: user._id, answerText: 'A1' });

    const res = await request(app).get(`/api/questions/${question._id}/answers`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
  });

  it('returns 404 when no answers exist for question', async () => {
    const question = await createQuestion();

    const res = await request(app).get(`/api/questions/${question._id}/answers`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 when question id is unknown', async () => {
    const res = await request(app).get(`/api/questions/${new mongoose.Types.ObjectId()}/answers`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/questions', () => {
  it('creates question with valid token', async () => {
    const user = await createUser();

    const res = await request(app)
      .post('/api/questions')
      .set('Authorization', authHeaderFor(user))
      .send({
        title: 'Created by API',
        description: 'Description',
        tags: 'api,test',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Created by API');
  });

  it('returns 401 when token is missing', async () => {
    const res = await request(app)
      .post('/api/questions')
      .send({ title: 'X', description: 'Y', tags: 'z' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 for missing title', async () => {
    const user = await createUser();

    const res = await request(app)
      .post('/api/questions')
      .set('Authorization', authHeaderFor(user))
      .send({ description: 'Only description', tags: 'x' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('PUT /api/questions/:id', () => {
  it('updates question as owner', async () => {
    const owner = await createUser();
    const q = await createQuestion({ author: owner._id });

    const res = await request(app)
      .put(`/api/questions/${q._id}`)
      .set('Authorization', authHeaderFor(owner))
      .send({ title: 'Updated title', description: 'Updated desc', tags: 'updated' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Updated title');
  });

  it('returns 403 for non-owner non-admin', async () => {
    const owner = await createUser();
    const other = await createUser();
    const q = await createQuestion({ author: owner._id });

    const res = await request(app)
      .put(`/api/questions/${q._id}`)
      .set('Authorization', authHeaderFor(other))
      .send({ title: 'Hack edit', description: 'No', tags: 'hack' });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 for unknown question id', async () => {
    const user = await createUser();

    const res = await request(app)
      .put(`/api/questions/${new mongoose.Types.ObjectId()}`)
      .set('Authorization', authHeaderFor(user))
      .send({ title: 'Missing', description: 'Missing', tags: 'none' });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('DELETE /api/questions/:id', () => {
  it('deletes question as owner', async () => {
    const owner = await createUser();
    const q = await createQuestion({ author: owner._id });
    await createAnswer({ questionId: q._id, author: owner._id });

    const res = await request(app)
      .delete(`/api/questions/${q._id}`)
      .set('Authorization', authHeaderFor(owner));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(await Question.findById(q._id)).toBeNull();
    expect(await Answer.countDocuments({ questionId: q._id })).toBe(0);
  });

  it('returns 403 for non-owner non-admin', async () => {
    const owner = await createUser();
    const other = await createUser();
    const q = await createQuestion({ author: owner._id });

    const res = await request(app)
      .delete(`/api/questions/${q._id}`)
      .set('Authorization', authHeaderFor(other));

    expect(res.status).toBe(403);
  });

  it('returns 404 for unknown question id', async () => {
    const user = await createUser();

    const res = await request(app)
      .delete(`/api/questions/${new mongoose.Types.ObjectId()}`)
      .set('Authorization', authHeaderFor(user));

    expect(res.status).toBe(404);
  });
});

describe('POST /api/questions/:id/upvote', () => {
  it('upvotes question for authenticated user', async () => {
    const user = await createUser();
    const q = await createQuestion();

    const res = await request(app)
      .post(`/api/questions/${q._id}/upvote`)
      .set('Authorization', authHeaderFor(user));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.voteCount).toBe(1);
  });

  it('returns 401 when token is missing', async () => {
    const q = await createQuestion();

    const res = await request(app).post(`/api/questions/${q._id}/upvote`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 500 for unknown question id', async () => {
    const user = await createUser();

    const res = await request(app)
      .post(`/api/questions/${new mongoose.Types.ObjectId()}/upvote`)
      .set('Authorization', authHeaderFor(user));

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/questions/:id/downvote', () => {
  it('downvotes question for authenticated user', async () => {
    const user = await createUser();
    const q = await createQuestion();

    const res = await request(app)
      .post(`/api/questions/${q._id}/downvote`)
      .set('Authorization', authHeaderFor(user));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.voteCount).toBe(-1);
  });

  it('returns 401 when token is missing', async () => {
    const q = await createQuestion();

    const res = await request(app).post(`/api/questions/${q._id}/downvote`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 500 for unknown question id', async () => {
    const user = await createUser();

    const res = await request(app)
      .post(`/api/questions/${new mongoose.Types.ObjectId()}/downvote`)
      .set('Authorization', authHeaderFor(user));

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/questions/:questionId/answers', () => {
  it('creates answer for authenticated user', async () => {
    const user = await createUser();
    const q = await createQuestion();

    const res = await request(app)
      .post(`/api/questions/${q._id}/answers`)
      .set('Authorization', authHeaderFor(user))
      .send({ answerText: 'Created from questions endpoint' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.answerText).toBe('Created from questions endpoint');
  });

  it('returns 401 when token is missing', async () => {
    const q = await createQuestion();

    const res = await request(app)
      .post(`/api/questions/${q._id}/answers`)
      .send({ answerText: 'No auth' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 when answerText is missing', async () => {
    const user = await createUser();
    const q = await createQuestion();

    const res = await request(app)
      .post(`/api/questions/${q._id}/answers`)
      .set('Authorization', authHeaderFor(user))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 when question does not exist', async () => {
    const user = await createUser();

    const res = await request(app)
      .post(`/api/questions/${new mongoose.Types.ObjectId()}/answers`)
      .set('Authorization', authHeaderFor(user))
      .send({ answerText: 'Unknown question' });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
