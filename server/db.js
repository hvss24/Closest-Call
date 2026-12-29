// MongoDB is optional: without it the game still runs on the bundled questions.
import mongoose from 'mongoose';
import bundled from './questions.json' with { type: 'json' };
import { ranking } from './match.js';

const Question = mongoose.model('Question', new mongoose.Schema({
  text: { type: String, required: true, unique: true },
  answer: { type: Number, required: true },
}));

const Result = mongoose.model('Result', new mongoose.Schema({
  tournament: Boolean,
  playerCount: Number,
  finalStandings: [{ _id: false, name: String, score: Number }],
}, { timestamps: true }));

let questions = bundled;
export const getQuestions = () => questions;

export async function connectDb(uri) {
  if (!uri) return console.log('No MONGODB_URI: using bundled questions, results not saved');
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    if ((await Question.countDocuments()) === 0) await Question.insertMany(bundled);
    const stored = await Question.find().lean();
    if (stored.length >= 7) questions = stored.map(({ text, answer }) => ({ text, answer }));
    console.log(`MongoDB connected: ${questions.length} questions`);
  } catch (err) {
    console.error('MongoDB unavailable, using bundled questions:', err.message);
  }
}

export function saveResult(room) {
  if (mongoose.connection.readyState !== 1) return;
  const [final] = room.match.tables;
  Result.create({
    tournament: room.match.tournament,
    playerCount: room.players.length,
    finalStandings: ranking(final).map((id) => ({
      name: final.players.find((p) => p.id === id).name,
      score: final.game.scores[id],
    })),
  }).catch((err) => console.error('Could not save result:', err.message));
}
