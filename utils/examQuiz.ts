import { ExamQuizData, ExamQuizQuestion } from '../types';

const EXAM_MARKING_PRESETS: Array<{ pattern: RegExp; pos: number; neg: number }> = [
  { pattern: /\b(?:jee\s*(?:main|mains|adv|advanced)|neet|bitsat|viteee|cuet)\b/i, pos: 4, neg: 1 },
  { pattern: /\bupsc\b|\bcivil\s+services\b|\bprelims\b|\bnda\b|\bcds\b/i, pos: 2, neg: 0.66 },
  { pattern: /\bssc\b|\bcgl\b|\bchsl\b|\bcpo\b/i, pos: 2, neg: 0.5 },
  { pattern: /\bcat\b|\bxat\b|\biift\b/i, pos: 3, neg: 1 },
  { pattern: /\bgate\b/i, pos: 1, neg: 0.33 },
  { pattern: /\bclat\b|\bibps\b|\bsbi\b|\brbi\b|\bbanking\b|\brrb\b/i, pos: 1, neg: 0.25 },
  { pattern: /\b(?:sat|gre|gmat|olympiad)\b/i, pos: 1, neg: 0 },
];

export function inferExamMarkingScheme(examName: string): { positiveMarks: number; negativeMarks: number } {
  for (const preset of EXAM_MARKING_PRESETS) {
    if (preset.pattern.test(examName)) {
      return { positiveMarks: preset.pos, negativeMarks: preset.neg };
    }
  }
  return { positiveMarks: 1, negativeMarks: 0 };
}

export function isCompetitiveExamRequest(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  const hasQuizWord = /\b(?:question|questions|mcq|mcqs|quiz|mock\s*test|practice\s*set|test\s*series|sample\s*paper|pyq|pyqs|previous\s*year|asked\s+in|came\s+in|past\s+paper|paper\s+\d)\b/i.test(clean);
  const hasExamName = /\b(?:jee|neet|upsc|ias|ips|gate|cat|xat|ssc|cgl|chsl|ibps|sbi|rbi|rrb|clat|nda|cds|cuet|sat|gre|gmat|ca\s+foundation|olympiad|competitive\s+exam|entrance\s+exam|pcs|psc|ugc\s+net|csir)\b/i.test(clean);
  const hasOptionsAsk = /\b(?:with\s+options|4\s+options|four\s+options|multiple\s+choice|give\s+options)\b/i.test(clean);
  return (hasQuizWord && (hasExamName || hasOptionsAsk)) || (hasExamName && /\b(?:create|make|generate|give|prepare|ask|practice|solve)\b/i.test(clean));
}

export function isPreviousYearExamQuestionRequest(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  return /\b(?:pyq|pyqs|previous\s+year|past\s+year|past\s+paper|asked\s+in|came\s+in|which\s+(?:the\s+)?(?:particular\s+)?exam\s+asked|actually\s+asked|real\s+exam\s+question|official\s+paper)\b/i.test(
    clean
  );
}

/**
 * Extracts a `[TAG_NAME: { ... }]` block using balanced brace scanning so nested JSON arrays,
 * objects, and LaTeX braces `{}` inside strings never truncate prematurely.
 */
export function extractBalancedTagJson(
  rawText: string,
  tagPrefix: string
): { startIndex: number; endIndex: number; jsonText: string } | null {
  const upperRaw = rawText.toUpperCase();
  const upperTag = tagPrefix.toUpperCase();
  const tagIdx = upperRaw.indexOf(upperTag);
  if (tagIdx === -1) return null;

  const braceStart = rawText.indexOf('{', tagIdx + tagPrefix.length);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = braceStart; i < rawText.length; i++) {
    const ch = rawText[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\') {
      if (inString) escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          let endIndex = i + 1;
          while (endIndex < rawText.length && /\s/.test(rawText[endIndex])) {
            endIndex++;
          }
          if (rawText[endIndex] === ']') {
            endIndex++;
          }
          return {
            startIndex: tagIdx,
            endIndex,
            jsonText: rawText.slice(braceStart, i + 1),
          };
        }
      }
    }
  }

  return null;
}

/**
 * Repairs unescaped LaTeX backslashes (e.g. `\frac`, `\theta`, `\neq`, `\beta`, `\right`) and
 * trailing commas that LLMs sometimes emit inside JSON string literals.
 */
function repairJsonBackslashesAndCommas(jsonText: string): string {
  // Replace invalid JSON escape sequences inside strings, plus `\f`, `\b`, `\n`, `\r`, `\t` when
  // followed by letters indicating LaTeX commands (e.g., `\frac`, `\beta`, `\neq`, `\right`, `\theta`, `\times`).
  const latexCommandFollow = /^(?:frac|forall|fbox|beta|binom|bar|big|begin|bmod|neq|nabla|nu|not|natural|rightarrow|Rightarrow|right|rho|real|theta|times|tau|tan|text|tilde|top|triangle|to|tanh)/;
  let out = '';
  let inString = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (ch === '"' && (i === 0 || jsonText[i - 1] !== '\\')) {
      inString = !inString;
      out += ch;
      continue;
    }

    if (inString && ch === '\\') {
      const next = jsonText[i + 1];
      if (!next) {
        out += '\\\\';
        continue;
      }
      if (next === '\\' || next === '"' || next === '/') {
        out += ch + next;
        i++;
        continue;
      }
      if (next === 'u' && /^[0-9a-fA-F]{4}/.test(jsonText.slice(i + 2, i + 6))) {
        out += jsonText.slice(i, i + 6);
        i += 5;
        continue;
      }
      if ('fbnrt'.includes(next)) {
        const rest = jsonText.slice(i + 1);
        if (latexCommandFollow.test(rest)) {
          out += '\\\\' + next;
          i++;
          continue;
        }
        out += ch + next;
        i++;
        continue;
      }
      // Any other `\x` (like `\alpha`, `\sqrt`, `\pi`, `\cdot`) is invalid JSON escape -> escape the backslash
      out += '\\\\' + next;
      i++;
      continue;
    }

    out += ch;
  }

  return out.replace(/,\s*([\]}])/g, '$1');
}

function stripOptionLabelPrefix(opt: string): string {
  return String(opt || '')
    .trim()
    .replace(/^(?:\([A-Ea-e1-5]\)|[A-Ea-e1-5][.)\]])\s+/, '')
    .trim();
}

function normalizeQuizPayload(raw: any): ExamQuizData | null {
  if (!raw || !Array.isArray(raw.questions) || raw.questions.length === 0) {
    return null;
  }

  const examName = String(raw.examName || raw.exam || 'Competitive Exam').trim();
  const defaults = inferExamMarkingScheme(examName);

  const positiveMarks =
    typeof raw.positiveMarks === 'number' && Number.isFinite(raw.positiveMarks) && raw.positiveMarks > 0
      ? raw.positiveMarks
      : defaults.positiveMarks;
  const negativeMarks =
    typeof raw.negativeMarks === 'number' && Number.isFinite(raw.negativeMarks) && raw.negativeMarks >= 0
      ? raw.negativeMarks
      : defaults.negativeMarks;

  const questions: ExamQuizQuestion[] = [];
  raw.questions.forEach((item: any, idx: number) => {
    const qText = String(item?.question || item?.prompt || '').trim();
    const rawOpts = Array.isArray(item?.options) ? item.options : [];
    const options = rawOpts.map((o: any) => stripOptionLabelPrefix(String(o ?? ''))).filter(Boolean);
    if (!qText || options.length < 2) return;

    let correctIndex = Number(item?.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      if (typeof item?.correctOption === 'string') {
        const letter = item.correctOption.trim().toUpperCase().charCodeAt(0) - 65;
        correctIndex = letter >= 0 && letter < options.length ? letter : 0;
      } else {
        correctIndex = 0;
      }
    }

    const diffRaw = String(item?.difficulty || '').trim().toLowerCase();
    const difficulty: 'Easy' | 'Medium' | 'Hard' | undefined =
      diffRaw === 'easy' ? 'Easy' : diffRaw === 'hard' ? 'Hard' : diffRaw === 'medium' ? 'Medium' : undefined;

    questions.push({
      id: String(item?.id || `q_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
      question: qText,
      options,
      correctIndex,
      explanation: String(item?.explanation || item?.solution || 'Review the core concept behind the correct choice.').trim(),
      subject: item?.subject ? String(item.subject).trim() : undefined,
      topic: item?.topic ? String(item.topic).trim() : undefined,
      difficulty,
      askedIn: item?.askedIn ? String(item.askedIn).trim() : undefined,
    });
  });

  if (questions.length === 0) return null;

  const isPYQ = Boolean(raw.isPYQ) || questions.some((q) => Boolean(q.askedIn));

  return {
    id: `quiz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    examName,
    title: String(raw.title || (isPYQ ? `${examName} Previous Year Questions` : `${examName} Practice Set`)).trim(),
    isPYQ,
    positiveMarks,
    negativeMarks,
    questions,
    selectedAnswers: {},
    submitted: false,
  };
}

export function parseExamQuizTag(fullText: string): { quiz: ExamQuizData | null; cleanedText: string } {
  const extracted = extractBalancedTagJson(fullText, '[EXAM_QUIZ:');
  if (!extracted) {
    return { quiz: null, cleanedText: fullText };
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(extracted.jsonText);
  } catch {
    try {
      parsed = JSON.parse(repairJsonBackslashesAndCommas(extracted.jsonText));
    } catch {
      parsed = null;
    }
  }

  const quiz = normalizeQuizPayload(parsed);
  const cleanedText = `${fullText.slice(0, extracted.startIndex)}${fullText.slice(extracted.endIndex)}`.trim();

  return { quiz, cleanedText };
}

export function calculateExamQuizScore(
  quiz: ExamQuizData,
  selectedAnswers: Record<string, number>
): {
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracyPercent: number;
} {
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  for (const q of quiz.questions) {
    const picked = selectedAnswers[q.id];
    if (typeof picked !== 'number' || picked < 0 || picked >= q.options.length) {
      unattemptedCount++;
    } else if (picked === q.correctIndex) {
      correctCount++;
    } else {
      wrongCount++;
    }
  }

  const rawScore = correctCount * quiz.positiveMarks - wrongCount * quiz.negativeMarks;
  const score = Math.round(rawScore * 100) / 100;
  const maxScore = Math.round(quiz.questions.length * quiz.positiveMarks * 100) / 100;
  const attempted = correctCount + wrongCount;
  const accuracyPercent = attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;

  return {
    score,
    maxScore,
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracyPercent,
  };
}

export function buildExamQuizPdfMarkdown(quiz: ExamQuizData): string {
  const selected = quiz.selectedAnswers || {};
  const stats = calculateExamQuizScore(quiz, selected);

  const lines: string[] = [
    `# ${quiz.title}`,
    `**Exam:** ${quiz.examName} | **Type:** ${quiz.isPYQ ? 'Previous Year / Exam-Asked Questions' : 'Mock Practice Set'} | **Marking:** +${quiz.positiveMarks} / -${quiz.negativeMarks}`,
    '',
  ];

  if (quiz.submitted) {
    lines.push(
      `## Score Report`,
      `- **Score:** ${stats.score} / ${stats.maxScore}`,
      `- **Accuracy:** ${stats.accuracyPercent}%`,
      `- **Correct:** ${stats.correctCount} | **Wrong:** ${stats.wrongCount} | **Unattempted:** ${stats.unattemptedCount}`,
      ''
    );
  }

  lines.push('## Questions', '');
  quiz.questions.forEach((q, idx) => {
    const metaBits = [q.askedIn, q.subject, q.topic, q.difficulty].filter(Boolean);
    lines.push(`### Q${idx + 1}. ${q.question}`);
    if (metaBits.length > 0) {
      lines.push(`*${metaBits.join(' · ')}*`);
    }
    q.options.forEach((opt, optIdx) => {
      const letter = String.fromCharCode(65 + optIdx);
      const pickedMark = selected[q.id] === optIdx ? ' *(Your choice)*' : '';
      lines.push(`- **${letter}.** ${opt}${pickedMark}`);
    });
    lines.push('');
  });

  lines.push('## Answer Key & Explanations', '');
  quiz.questions.forEach((q, idx) => {
    const letter = String.fromCharCode(65 + q.correctIndex);
    lines.push(`**Q${idx + 1}:** Correct Answer **${letter}** — ${q.explanation}`, '');
  });

  return lines.join('\n');
}
