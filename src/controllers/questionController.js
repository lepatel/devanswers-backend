import {
	createQuestionService,
	deleteQuestionService,
	downvoteQuestionService,
	getAllQuestionsService,
	getQuestionByIdService,
	upvoteQuestionService,
	updateQuestionService,
} from '../services/questionService.js';

export const createQuestion = async (req, res) => {
	const { title, description, tags } = req.body;
	const author = req.user.id;
	const question = await createQuestionService(title, description, tags, author);

	res.status(201).json({
		success: true,
		message: 'Question created successfully',
		data: question,
	});
};

export const getAllQuestions = async (req, res) => {
	const questions = await getAllQuestionsService();

	res.status(200).json({
		success: true,
		message: 'Questions fetched successfully',
		data: questions,
	});
};

export const getQuestionById = async (req, res) => {
	const id = req.params.id ?? req.params.questionId;
	const question = await getQuestionByIdService(id);

	res.status(200).json({
		success: true,
		message: 'Question fetched successfully',
		data: question,
	});
};

export const updateQuestion = async (req, res) => {
	const id = req.params.id ?? req.params.questionId;
	const { title, description, tags } = req.body;
	const question = await updateQuestionService(id, title, description, tags, req.user);

	res.status(200).json({
		success: true,
		message: 'Question updated successfully',
		data: question,
	});
};

export const deleteQuestion = async (req, res) => {
	const id = req.params.id ?? req.params.questionId;
	await deleteQuestionService(id, req.user);

	res.status(200).json({
		success: true,
		message: 'Question deleted successfully',
		data: {},
	});
};

export const upvoteQuestion = async (req, res) => {
	const id = req.params.id ?? req.params.questionId;
	const userId = req.user.id;
	const question = await upvoteQuestionService(id, userId);

	res.status(200).json({
		success: true,
		message: 'Question upvoted successfully',
		data: question,
	});
};

export const downvoteQuestion = async (req, res) => {
	const id = req.params.id ?? req.params.questionId;
	const userId = req.user.id;
	const question = await downvoteQuestionService(id, userId);

	res.status(200).json({
		success: true,
		message: 'Question downvoted successfully',
		data: question,
	});
};