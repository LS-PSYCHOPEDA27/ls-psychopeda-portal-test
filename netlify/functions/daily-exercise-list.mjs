import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { getVerifiedExerciseVisitor } from '../shared/daily-exercise-auth.mjs';
export async function handler(event) {
  const headers = cors(event, 'GET, OPTIONS'); if (!headers) return json(403, { ok:false, error:'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode:204, headers, body:'' };
  if (event.httpMethod !== 'GET') return json(405, { ok:false, error:'Méthode non autorisée.' }, headers);
  try {
    const visitor = await getVerifiedExerciseVisitor(event);
    if (!visitor.ok) return json(visitor.statusCode, { ok:false, error:visitor.error }, headers);
    const today = new Date().toISOString().slice(0,10);
    const result = await supabaseRequest('daily_exercises?exercise_date=eq.' + today + '&is_published=eq.true&select=id,exercise_date,subject,title,question,options,position&order=subject.asc,position.asc');
    if (!result.ok) throw new Error('DAILY_EXERCISE_LIST_FAILED');
    return json(200, { ok:true, exercise_date:today, exercises:await result.json() }, headers);
  } catch(error) { console.error('daily-exercise-list:', error.message); return json(503, { ok:false, error:'Les exercices attendent la migration et la publication des contenus.' }, headers); }
}
