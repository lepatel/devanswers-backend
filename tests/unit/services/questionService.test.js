import { beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import './../../../tests/setup.js';

import User from '../../../src/models/User.js';
import Tag from '../../../src/models/Tag.js';
import Question from '../../../src/models/Question.js';
import Answer from '../../../src/models/Answer.js';
import {
  createQuestionService,
  deleteQuestionService,
  downvoteQuestionService,
  getAllQuestionsService,
  getQuestionByIdService,
  upvoteQuestionService,
  updateQuestionService,
  voteQuestionService,
} from '../../../src/services/questionService.js';

const createUser = async (overrides = {}) =>
  User.create({
    name: 'User',
    email: `user-${new mongoose.Types.ObjectId()}@mail.com`,
    password: 'hashed_password',
    isAdmin: false,
    ...overrides,
  });

const createTag = async (name) => Tag.create({ name });

const createQuestion = async (overrides = {}) => {
  const author = overrides.author ?? (await createUser())._id;
  return Question.create({
    title: 'Sample question',
    description: 'Sample description',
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
    answerText: 'Sample answer',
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

describe('getAllQuestionsService', () => {
  it('returns all questions with populated author/tags and answerCount', async () => {
    const author = await createUser({ name: 'Alice' });
    const tag = await createTag('javascript');
    const q = await createQuestion({ author: author._id, tags: [tag._id] });
    await createAnswer({ questionId: q._id, author: author._id });

    const data = await getAllQuestionsService();

    expect(data).toHaveLength(1);
    expect(data[0].author.name).toBe('Alice');
    expect(data[0].tags).toHaveLength(1);
    expect(data[0].answerCount).toBe(1);
  });

  it('sorts by newest first', async () => {
    const author = await createUser();
    await createQuestion({ author: author._id, title: 'Old one', createdAt: new Date('2025-01-01') });
    await createQuestion({ author: author._id, title: 'New one', createdAt: new Date('2025-02-01') });

    const data = await getAllQuestionsService();
    expect(data[0].title).toBe('New one');
  });

  it('throws 404 when no questions are present', async () => {
    await expect(getAllQuestionsService()).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('getQuestionByIdService', () => {
  it('returns question with answers and answerCount', async () => {
    const author = await createUser({ name: 'Bob' });
    const tag = await createTag('nodejs');
    const q = await createQuestion({ author: author._id, tags: [tag._id] });
    await createAnswer({ questionId: q._id, author: author._id, answerText: 'A1' });

    const data = await getQuestionByIdService(q._id);

    expect(data.author.name).toBe('Bob');
    expect(data.tags).toHaveLength(1);
    expect(data.answers).toHaveLength(1);
    expect(data.answerCount).toBe(1);
  });

  it('increments views by 1', async () => {
    const q = await createQuestion();
    expect(q.views).toBe(0);

    await getQuestionByIdService(q._id);

    const updated = await Question.findById(q._id);
    expect(updated.views).toBe(1);
  });

  it('throws 404 for unknown question id', async () => {
    await expect(getQuestionByIdService(new mongoose.Types.ObjectId())).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('createQuestionService', () => {
  it('creates question from positional args and creates missing tags', async () => {
    const author = await createUser();

    const result = await createQuestionService(
      'How to test?',
      'Need a test strategy',
      'javascript,testing',
      author._id,
    );

    expect(result.title).toBe('How to test?');
    expect(result.tags).toHaveLength(2);

    const tags = await Tag.find({});
    expect(tags).toHaveLength(2);
  });

  it('creates question from payload style and resolves existing tag', async () => {
    const author = await createUser();
    const existing = await createTag('express');

    const result = await createQuestionService({
      title: 'Express question',
      description: 'Routing details',
      tags: `${existing._id},api`,
      author: author._id,
    });

    expect(result.tags).toHaveLength(2);
  });

  it('throws 400 for missing required fields', async () => {
    const author = await createUser();
    await expect(createQuestionService('', 'desc', 'tag', author._id)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws 400 for invalid tags type', async () => {
    const author = await createUser();
    await expect(createQuestionService('t', 'd', 123, author._id)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('updateQuestionService', () => {
  it('allows owner to update question fields', async () => {
    const owner = await createUser();
    const question = await createQuestion({ author: owner._id });

    const updated = await updateQuestionService(
      question._id,
      'Updated title',
      'Updated desc',
      'updatedTag',
      { id: owner._id, isAdmin: false },
    );

    expect(updated.title).toBe('Updated title');
    expect(updated.tags).toHaveLength(1);
  });

  it('allows admin to update another user question', async () => {
    const owner = await createUser();
    const admin = await createUser({ isAdmin: true });
    const question = await createQuestion({ author: owner._id });

    const updated = await updateQuestionService(
      question._id,
      'Admin edit',
      'Admin description',
      'adminTag',
      { id: admin._id, isAdmin: true },
    );

    expect(updated.title).toBe('Admin edit');
  });

  it('throws 403 for non-owner non-admin', async () => {
    const owner = await createUser();
    const otherUser = await createUser();
    const question = await createQuestion({ author: owner._id });

    await expect(
      updateQuestionService(question._id, 'X', 'Y', 'tag', { id: otherUser._id, isAdmin: false }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('throws 404 when question does not exist', async () => {
    const user = await createUser();
    await expect(
      updateQuestionService(new mongoose.Types.ObjectId(), 'X', 'Y', 'tag', { id: user._id, isAdmin: false }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('deleteQuestionService', () => {
  it('deletes question and dependent answers for owner', async () => {
    const owner = await createUser();
    const question = await createQuestion({ author: owner._id });
    await createAnswer({ questionId: question._id, author: owner._id });

    await deleteQuestionService(question._id, { id: owner._id, isAdmin: false });

    expect(await Question.findById(question._id)).toBeNull();
    expect(await Answer.countDocuments({ questionId: question._id })).toBe(0);
  });

  it('allows admin to delete another user question', async () => {
    const owner = await createUser();
    const admin = await createUser({ isAdmin: true });
    const question = await createQuestion({ author: owner._id });

    await deleteQuestionService(question._id, { id: admin._id, isAdmin: true });
    expect(await Question.findById(question._id)).toBeNull();
  });

  it('throws 403 for non-owner non-admin', async () => {
    const owner = await createUser();
    const other = await createUser();
    const question = await createQuestion({ author: owner._id });

    await expect(deleteQuestionService(question._id, { id: other._id, isAdmin: false })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('throws 404 when question does not exist', async () => {
    const user = await createUser();
    await expect(deleteQuestionService(new mongoose.Types.ObjectId(), { id: user._id, isAdmin: false })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('upvoteQuestionService', () => {
  it('adds user upvote', async () => {
    const user = await createUser();
    const question = await createQuestion();

    const result = await upvoteQuestionService(question._id, user._id);
    expect(result.upvotes.map(String)).toContain(String(user._id));
    expect(result.voteCount).toBe(1);
  });

  it('removes downvote and adds upvote', async () => {
    const user = await createUser();
    const question = await createQuestion({ downvotes: [user._id], voteCount: -1 });

    const result = await upvoteQuestionService(question._id, user._id);
    expect(result.downvotes.map(String)).not.toContain(String(user._id));
    expect(result.upvotes.map(String)).toContain(String(user._id));
    expect(result.voteCount).toBe(1);
  });

  it('throws on unknown question', async () => {
    const user = await createUser();
    await expect(upvoteQuestionService(new mongoose.Types.ObjectId(), user._id)).rejects.toBeTruthy();
  });
});

describe('downvoteQuestionService', () => {
  it('adds user downvote', async () => {
    const user = await createUser();
    const question = await createQuestion();

    const result = await downvoteQuestionService(question._id, user._id);
    expect(result.downvotes.map(String)).toContain(String(user._id));
    expect(result.voteCount).toBe(-1);
  });

  it('removes upvote and adds downvote', async () => {
    const user = await createUser();
    const question = await createQuestion({ upvotes: [user._id], voteCount: 1 });

    const result = await downvoteQuestionService(question._id, user._id);
    expect(result.upvotes.map(String)).not.toContain(String(user._id));
    expect(result.downvotes.map(String)).toContain(String(user._id));
    expect(result.voteCount).toBe(-1);
  });

  it('throws on unknown question', async () => {
    const user = await createUser();
    await expect(downvoteQuestionService(new mongoose.Types.ObjectId(), user._id)).rejects.toBeTruthy();
  });
});

describe('voteQuestionService', () => {
  it('handles upvote path', async () => {
    const user = await createUser();
    const question = await createQuestion();

    const result = await voteQuestionService(question._id, user._id, 'upvote');
    expect(result.voteCount).toBe(1);
  });

  it('handles downvote path', async () => {
    const user = await createUser();
    const question = await createQuestion();

    const result = await voteQuestionService(question._id, user._id, 'downvote');
    expect(result.voteCount).toBe(-1);
  });

  it('throws 400 for invalid vote type', async () => {
    const user = await createUser();
    const question = await createQuestion();

    await expect(voteQuestionService(question._id, user._id, 'other')).rejects.toMatchObject({ statusCode: 400 });
  });
});
