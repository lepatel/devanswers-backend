import mongoose from 'mongoose';
import Question from '../models/Question.js';
import Tag from '../models/Tag.js';
import Answer from '../models/Answer.js';
import { createAppError } from '../utils/createAppError.js';
import { handleVote } from './voteService.js';

const parseTags = (tags) => {
	if (tags === undefined || tags === null) {
		return [];
	}

	if (Array.isArray(tags)) {
		return tags.map((tag) => String(tag).trim()).filter(Boolean);
	}

	if (typeof tags === 'string') {
		return tags.split(',').map((tag) => tag.trim()).filter(Boolean);
	}

	throw createAppError('tags must be a comma-separated string', 400);
};

const resolveTagIds = async (tags) => {
	const parsedTags = parseTags(tags);
	const resolvedTagIds = await Promise.all(
		parsedTags.map(async (tagValue) => {
			if (mongoose.Types.ObjectId.isValid(tagValue)) {
				const existingTagById = await Tag.findById(tagValue);
				if (existingTagById) {
					return existingTagById._id;
				}
			}

			const existingTagByName = await Tag.findOne({ name: tagValue });
			if (existingTagByName) {
				return existingTagByName._id;
			}

			const createdTag = await Tag.create({ name: tagValue });
			return createdTag._id;
		}),
	);

	return [...new Set(resolvedTagIds.map((id) => id.toString()))];
};

export const getAllQuestionsService = async () => {
	const questions = await Question.find({})
		.populate({ path: 'author', select: 'name' })
		.populate('tags')
		.sort({ createdAt: -1 });

	if (!questions || questions.length === 0) {
		throw createAppError('Questions not found', 404);
	}

	const questionsWithCounts = await Promise.all(
		questions.map(async (question) => {
			const answerCount = await Answer.countDocuments({ questionId: question._id });
			return { ...question.toObject(), answerCount };
		}),
	);

	return questionsWithCounts;
};

export const getQuestionByIdService = async (id) => {
	const question = await Question.findById(id)
		.populate({ path: 'author', select: 'name' })
		.populate('tags');

	if (!question) {
		throw createAppError('Question not found', 404);
	}

	question.views += 1;
	await question.save();

	const answers = await Answer.find({ questionId: question._id })
		.populate({ path: 'author', select: 'name' })
		.sort({ createdAt: -1 });

	return { ...question.toObject(), answers, answerCount: answers.length };
};

export const createQuestionService = async (titleOrPayload, descriptionArg, tagsArg, authorArg) => {
	const isPayloadStyle = typeof titleOrPayload === 'object' && titleOrPayload !== null;
	const title = isPayloadStyle ? titleOrPayload.title : titleOrPayload;
	const description = isPayloadStyle ? titleOrPayload.description : descriptionArg;
	const tags = isPayloadStyle ? titleOrPayload.tags : tagsArg;
	const author = isPayloadStyle ? titleOrPayload.author ?? titleOrPayload.userId : authorArg;

	if (!title || !description || !author) {
		throw createAppError('title, description and author are required', 400);
	}

	const tagIds = await resolveTagIds(tags);
	const question = await Question.create({
		title: String(title).trim(),
		description: String(description).trim(),
		tags: tagIds,
		author,
	});

	return Question.findById(question._id)
		.populate({ path: 'author', select: 'name' })
		.populate('tags');
};

export const updateQuestionService = async (
	id,
	titleOrPayload,
	descriptionArg,
	tagsArg,
	loggedInUserArg,
) => {
	const isPayloadStyle = typeof titleOrPayload === 'object' && titleOrPayload !== null;
	const title = isPayloadStyle ? titleOrPayload.title : titleOrPayload;
	const description = isPayloadStyle ? titleOrPayload.description : descriptionArg;
	const tags = isPayloadStyle ? titleOrPayload.tags : tagsArg;
	const loggedInUser = isPayloadStyle ? descriptionArg : loggedInUserArg;

	const question = await Question.findById(id);
	if (!question) {
		throw createAppError('Question not found', 404);
	}

	const requesterId = loggedInUser?.id ?? loggedInUser?._id;
	const isOwner = requesterId && question.author.toString() === requesterId.toString();
	if (!isOwner && !loggedInUser?.isAdmin) {
		throw createAppError('Not authorized to update this question', 403);
	}

	if (title !== undefined) {
		question.title = String(title).trim();
	}

	if (description !== undefined) {
		question.description = String(description).trim();
	}

	if (tags !== undefined) {
		question.tags = await resolveTagIds(tags);
	}

	await question.save();

	return Question.findById(question._id)
		.populate({ path: 'author', select: 'name' })
		.populate('tags');
};

export const deleteQuestionService = async (id, loggedInUser) => {
	const question = await Question.findById(id);
	if (!question) {
		throw createAppError('Question not found', 404);
	}

	const requesterId = loggedInUser?.id ?? loggedInUser?._id;
	const isOwner = requesterId && question.author.toString() === requesterId.toString();
	if (!isOwner && !loggedInUser?.isAdmin) {
		throw createAppError('Not authorized to delete this question', 403);
	}

	await Promise.all([
		Answer.deleteMany({ questionId: question._id }),
		Question.findByIdAndDelete(question._id),
	]);
};

export const upvoteQuestionService = async (questionId, userId) => {
	const updatedQuestion = await handleVote(Question, questionId, userId, 'upvote');
	if (!updatedQuestion) {
		throw createAppError('Unable to upvote question', 400);
	}

	return updatedQuestion;
};

export const downvoteQuestionService = async (questionId, userId) => {
	const updatedQuestion = await handleVote(Question, questionId, userId, 'downvote');
	if (!updatedQuestion) {
		throw createAppError('Unable to downvote question', 400);
	}

	return updatedQuestion;
};

export const voteQuestionService = async (questionId, userId, voteType) => {
	if (voteType === 'upvote') {
		return upvoteQuestionService(questionId, userId);
	}

	if (voteType === 'downvote') {
		return downvoteQuestionService(questionId, userId);
	}

	throw createAppError('Invalid vote type', 400);
};