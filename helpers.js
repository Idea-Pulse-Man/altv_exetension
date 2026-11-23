/**
 * Plain helpers for the background worker: the ChatGPT prompt for a form's
 * open questions, reading its answer, and finding which job a page is for.
 * (The desktop agent's Apply, which these came from, has been removed: this is the only copy.)
 */

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const norm = (text) => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const compact = (text) => norm(text).replace(/[^a-z0-9]/g, '');

/** A company name as it shows on its pages: "Honest Health, Inc." → "honest health". */
function companyKey(name) {
  return norm(name)
    .replace(/[,.()&']/g, ' ')
    .replace(/\b(inc|llc|ltd|limited|corp|corporation|co|company|the|group|holdings|plc|gmbh|technologies|labs)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The jobs a page is for, from what is on it: the company in the site's
 * address (3 points), the company named on the page (2), the role named on
 * it (1). Only the best-scoring jobs, and only when the company was found.
 */
export function matchPage(jobs, url, info) {
  const host = hostOf(url);
  const labels = host.split(/[.-]/);
  const text = norm(`${info.title} ${info.text}`);
  const words = (phrase) => new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text);
  const scored = jobs
    .map((job) => {
      const key = companyKey(job.company);
      const tight = compact(key);
      if (tight.length < 3) return { job, score: 0 };
      let score = 0;
      if (labels.includes(tight) || (tight.length >= 5 && compact(host).includes(tight))) score += 3;
      if (words(key)) score += 2;
      if (score && job.role && text.includes(norm(job.role))) score += 1;
      return { job, score };
    })
    .filter((s) => s.score >= 2);
  if (!scored.length) return [];
  const best = Math.max(...scored.map((s) => s.score));
  return scored.filter((s) => s.score === best).map((s) => s.job);
}

/** The start date: tomorrow; from Thursday to Sunday, the next Monday (as apply-fill.js picks it). */
export function startDateText(now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  date.setDate(date.getDate() + ({ 4: 4, 5: 3, 6: 2, 0: 1 }[date.getDay()] ?? 1));
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const long = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return `${mm}/${dd}/${date.getFullYear()} (${long})`;
}

/** `data`: what romva.space gives for the application (GET /api/auto-make/apply/:bidId). */
export function questionsPrompt(data, questions, pageText) {
  const a = data.applicant ?? {};
  const lines = questions.flatMap((q) => {
    const notes = [q.required ? 'required' : 'optional'];
    if (q.kind === 'text') {
      notes.push(q.multiline ? 'text box' : 'one line');
      if (q.maxLength) notes.push(`at most ${q.maxLength} characters`);
    }
    if (q.kind === 'one') notes.push('pick one option');
    if (q.kind === 'many') notes.push('pick every option that applies, as a list');
    if (q.kind === 'tick') notes.push('a tick box: "Yes" ticks it, "No" leaves it empty');
    const out = [`- id "${q.id}" (${notes.join(', ')}): ${q.question}`];
    if (q.options?.length) out.push(`  options: ${q.options.map((o) => JSON.stringify(o)).join(' | ')}`);
    return out;
  });
  const details = [
    a.fullName,
    'name suffix: Sr',
    // Fixed, as apply-fill.js fills it: the current company is Airbnb, whatever the Resume lists first.
    `current company / current employer: Airbnb${a.currentTitle ? ` (current title: ${a.currentTitle})` : ''}`,
    // Fixed, as apply-fill.js fills it: every location question gets Millbrae.
    'lives in Millbrae, California, United States (current location; for a list without Millbrae, the San Francisco Bay Area)',
    a.phone && `phone: ${a.phone}`,
    // Fixed, as apply-fill.js fills them.
    'LinkedIn: https://www.linkedin.com/in/jonathan-bai-77636676/',
    'GitHub: https://github.com/jonathan0724',
    'portfolio / personal website: https://jonathan.dev',
    'X / Twitter account (only for a question that asks for it): https://twitter.com/jonathanbai',
    'Facebook account (only for a question that asks for it): https://www.facebook.com/jonathanbai',
    a.noticePeriod && `notice period: ${a.noticePeriod}`,
    // Fixed, as apply-fill.js fills them.
    'gender: Man (Male)',
    'race / ethnicity: South Asian (Asian, not Hispanic or Latino)',
    'veteran status (also when the form misspells it, "Vetaran Status"): No, not a veteran or active member',
    'disability: No',
    'sexual orientation: Heterosexual',
    'transgender: No',
    'age: 30-39 (over 18 and over 21)',
    'a parent (for "which communities do you belong to": Parent only, not "None of the above")',
    'U.S. citizen',
    'security clearance: holds an active US Government Secret clearance (level: "Secret"; not Top Secret, no TS/SCI)',
    'education: Bachelor\'s Degree from University of California - Berkeley, GPA 3.8',
    'not a student',
    'primary language: English',
    'does not want to relocate (move) for work',
  ].filter(Boolean);
  return [
    `You are filling in a job application form for the applicant below, who is applying to "${data.role}" at ${data.company}.`,
    'Answer every question as the applicant, from their Resume and from the job post (what the company does, the role, the work).',
    '',
    'Text answers:',
    '- Simple and plain, like a real person typing it quickly: first person, short sentences, everyday words.',
    '- Specific: name real things from the Resume (projects, tools, results) and from the job post. No buzzwords or filler ("passionate", "thrilled", "leverage", "excited to", "synergy"), no em dashes, no markdown, no headings.',
    '- A text box gets 2 to 4 sentences; when the question asks for bullet points, 2 to 4 short lines each starting with "- ". A one-line field gets a few words or a number.',
    '- No links or contact details inside a written answer: never put the GitHub link, the portfolio / website link, LinkedIn, X / Twitter, Facebook, email or phone in a text answer ("Additional information", "Cover letter", "Why this company", any free-text box), and never write "You can find my work at…". Give a link only when the question itself asks for that link (a "GitHub", "Portfolio", "Website", "X / Twitter", "Facebook" or "Link / URL" field), and then answer with the link alone.',
    '',
    'Choices:',
    '- Answer with the exact text of an option, copied from its list; for "pick every option that applies", a JSON list of option texts.',
    `- Gender, race / ethnicity, Hispanic or Latino, veteran status, disability, sexual orientation and transgender: answer with the applicant's own answer from the details below (gender, race, veteran status, disability, sexual orientation, transgender), in the words of the option that means the same ("Asian" → "Asian (Not Hispanic or Latino)"; "I am not a veteran" → "I am not a protected veteran"). Only when the details do not give it, choose the "I don't wish to answer" option.`,
    `- Any other question whose options include one like "I don't wish to answer", "Decline to self-identify" or "Prefer not to say": choose that one.`,
    '- The applicant is authorised to work and never needs visa sponsorship. "Are you legally authorized to work in the United States?" with options like "Yes, US Citizen" / "Yes, Green Card" / "No": the U.S. citizen one ("Yes, US Citizen"); any list with an option naming U.S. citizen: that option.',
    '- Security clearance: the applicant currently holds an active US Government Secret clearance. "What level of clearance do you hold?": "Secret". "Do you hold an active clearance?": "Yes". An active Top Secret or TS/SCI clearance: "No" (able or willing to obtain one: "Yes").',
    '- The applicant does not want to relocate: answer "No" to relocating or moving for the job.',
    '- The applicant is a U.S. citizen (citizenship: "U.S. Citizen"; country of citizenship: United States), is not a student (full-time or part-time: "No"), and their primary language is English. Leave a secondary or other language empty.',
    `- Start date or availability to start ("when can you start?", "ideal start date", "availability", "when are you available?"): ${startDateText()}. Notice period: ${a.noticePeriod || 'none'}. (Availability for interviews, hours or shifts is a different question: answer it from the Resume, or leave it empty.)`,
    '- "How did you hear about us": "Jobright AI" (Jobright) if offered, else "Indeed", else another job board option (a job site, LinkedIn, "Online"), else "Other"; never a job fair, an event, a referral or an employee. As text, write "Jobright AI".',
    '- Were you referred by someone: "No".',
    '- Dates of a past job or school ("Start date month", "Start date year", "End date month", "End date year", "Graduation year", in a Work Experience, Employment or Education entry): the own dates of that job or school on the Resume (a month name for a month, a 4-digit year for a year), never the availability / start date below.',
    '- A field of a past job, named "Work Experience N: …" ("Work Experience 2: Job Title", "Work Experience 2: Company"): the N-th job on the Resume, most recent first, exactly as the Resume writes it (its own job title and company; "current company: Airbnb" is only for a question about the current company). Its location: "Millbrae, CA, USA".',
    '- The applicant has never worked for the company applied to (or its parent or subsidiaries): "Have you previously been employed by …?", "Are you a current or former employee?", "Have you worked here before?": "No". The applicant knows nobody who works there: "Do you know anyone at …?", "Do you have relatives, family or friends employed by …?": "No".',
    "- Remote work: the applicant works from where they live (Millbrae, California): \"Yes\"; time zone Pacific (America/Los_Angeles); when they can work: \"I'm flexible\"; overlap with a U.S. team's working day: \"4 hours or more\" (the most offered); remote work experience: from the Resume.",
    '- GPA ("What was your overall college GPA?"): "3.8" (for a list of ranges, the one that holds 3.8). "Is your GPA at least 3.0?": "Yes".',
    '- Education: School / University / College: "University of California - Berkeley" (the option meaning it: "University of California, Berkeley", "UC Berkeley"; never Berkeley College or Berkeley City College). Degree / highest level of education: "Bachelor\'s Degree" (or the option meaning it: "Bachelor\'s", "Bachelors", "BS"). "Do you have a bachelor\'s degree?": "Yes".',
    '- Criminal record ("Have you been convicted of a felony?", a misdemeanor, a criminal offense): "No".',
    '- Lived or living in the U.S. ("Have you lived in the US for at least the last three years?"): "Yes".',
    '- A question that only applies "if yes" to an earlier question the applicant answers "No" to (sponsorship, a referral, a current visa…): answer "N/A".',
    '- OFAC / export control ("are you a citizen or resident of Cuba, Iran, North Korea, Russia, Syria, Sudan…"): "No".',
    '- Yes/no questions about skills or experience: answer truthfully from the Resume.',
    '- Tick boxes: "Yes" to confirm the information is true or to accept the privacy notice or terms needed to apply; "No" to newsletters, marketing and job alerts.',
    '- Text messages (SMS) about the application ("Do you consent to receive text messages…?"): "Yes", in a tick box or a choice.',
    '',
    'Salary / compensation expectations: if the job post or the application page gives a pay range for this role, answer the middle of it (for $120,000 to $180,000, answer 150000); if it gives none, answer 150000. Write a plain number with no "$" or commas, unless the field asks for a range or text; for a choice, pick the option that contains that number.',
    '',
    "Nobody referred the applicant. Never write a referrer's name or email: answer those with an empty string, or \"N/A\" when the question says to type N/A if not referred. If any other question needs a fact that is not in the Resume or the details below (a reference, an ID number, a date), or you are not sure, answer with an empty string too: the applicant fills it in.",
    '',
    'Reply with only this JSON, in one code block, with an answer for every id:',
    '{"answers":[{"id":"<id>","answer":"<text, or a list of option texts>"}]}',
    '',
    'Questions:',
    ...lines,
    '',
    `Applicant: ${details.join('; ')}.`,
    '',
    'Job post:',
    (data.jobDescription || '(not saved; see the application page below)').slice(0, 12_000),
    '',
    'The application page (company details, pay range):',
    (pageText || '(not available)').slice(0, 8_000),
    '',
    'Resume (JSON):',
    (data.resumeText || '(not available)').slice(0, 12_000),
  ].join('\n');
}

export function parseAnswers(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('ChatGPT did not answer with JSON.');
  const parsed = JSON.parse(text.slice(start, end + 1));
  return Array.isArray(parsed?.answers) ? parsed.answers : [];
}
