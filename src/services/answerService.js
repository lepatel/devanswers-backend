import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import { createAppError } from '../utils/createAppError.js';
import { handleVote } from './voteService.js';

export const getAnswersByQuestionIdService = async (questionId) => {
	const answers = await Answer.find({ questionId })
		.populate({ path: 'author', select: 'name' })
		.sort({ createdAt: -1 });

	if (!answers || answers.length === 0) {
		throw createAppError('Answers not found', 404);
	}

	return answers;
};

export const createAnswerService = async (questionIdOrPayload, answerTextArg, authorArg) => {
	const isPayloadStyle = typeof questionIdOrPayload === 'object' && questionIdOrPayload !== null;
	const questionId = isPayloadStyle ? questionIdOrPayload.questionId : questionIdOrPayload;
	const answerText = isPayloadStyle ? questionIdOrPayload.answerText : answerTextArg;
	const author = isPayloadStyle
		? questionIdOrPayload.author ?? questionIdOrPayload.userId
		: authorArg;

	if (!questionId || !answerText || !author) {
		throw createAppError('questionId, answerText and author are required', 400);
	}

	const question = await Question.findById(questionId);
	if (!question) {
		throw createAppError('Question not found', 404);
	}

	const answer = await Answer.create({
		questionId,
		answerText: String(answerText).trim(),
		author,
	});

	return Answer.findById(answer._id).populate({ path: 'author', select: 'name' });
};

export const updateAnswerService = async (answerId, answerText, loggedInUser) => {
	const answer = await Answer.findById(answerId);
	if (!answer) {
		throw createAppError('Answer not found', 404);
	}

	const requesterId = loggedInUser?.id ?? loggedInUser?._id;
	const isOwner = requesterId && answer.author.toString() === requesterId.toString();
	if (!isOwner && !loggedInUser?.isAdmin) {
		throw createAppError('Not authorized to update this answer', 403);
	}

	answer.answerText = String(answerText).trim();
	await answer.save();

	return Answer.findById(answer._id).populate({ path: 'author', select: 'name' });
};

export const deleteAnswerService = async (answerId, loggedInUser) => {
	const answer = await Answer.findById(answerId);
	if (!answer) {
		throw createAppError('Answer not found', 404);
	}

	const requesterId = loggedInUser?.id ?? loggedInUser?._id;
	const isOwner = requesterId && answer.author.toString() === requesterId.toString();
	if (!isOwner && !loggedInUser?.isAdmin) {
		throw createAppError('Not authorized to delete this answer', 403);
	}

	await Answer.findByIdAndDelete(answerId);
};

export const upvoteAnswerService = async (answerId, userId) => {
	const updatedAnswer = await handleVote(Answer, answerId, userId, 'upvote');
	if (!updatedAnswer) {
		throw createAppError('Unable to upvote answer', 400);
	}

	return updatedAnswer;
};

export const downvoteAnswerService = async (answerId, userId) => {
	const updatedAnswer = await handleVote(Answer, answerId, userId, 'downvote');
	if (!updatedAnswer) {
		throw createAppError('Unable to downvote answer', 400);
	}

	return updatedAnswer;
};