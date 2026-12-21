// The assistant's identity and starter questions. To rename it, change BOT_NAME here AND edusynapse.assistant.name
// (environment variable ASSISTANT_NAME) in the backend so both agree.
export const BOT_NAME = 'Syna';
export const BOT_TAGLINE = 'Your EduSynapse assistant';

const SUGGESTIONS = {
  ADMIN: ['Which branch has the best attendance?', 'Any high-priority AI recommendations?', 'How is Chennai doing financially?', 'Which students need support?'],
  BRANCH_MANAGER: ['How is my branch performing?', 'Which students need support?', 'What is the admission forecast?', 'What was last month\'s profit?'],
  FACULTY: ['What is my branch\'s attendance?', 'How many students are enrolled?', 'What is the average assessment score?'],
};
export const suggestionsFor = (role) => SUGGESTIONS[role] || SUGGESTIONS.FACULTY;
