import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Download, RotateCcw, Sparkles, X } from 'lucide-react';
import { ExamQuizData, ExamQuizQuestion } from '../types';
import { buildExamQuizPdfMarkdown, calculateExamQuizScore } from '../utils/examQuiz';
import { formatMathMarkdown } from '../utils/mathFormat';
import { downloadMarkdownAsPdf } from '../utils/pdfExport';

interface ExamQuizCardProps {
  quiz: ExamQuizData;
  onUpdateQuiz?: (updated: ExamQuizData) => void;
  onAskFollowUp?: (prompt: string) => void;
}

const QUIZ_REMARK_PLUGINS = [remarkGfm, remarkMath];
const QUIZ_REHYPE_PLUGINS = [rehypeKatex];

const InlineMathMarkdown: React.FC<{ content: string; className?: string }> = ({ content, className = '' }) => (
  <div className={`prose prose-invert prose-sm max-w-none [&>p]:m-0 [&>p+p]:mt-2 ${className}`}>
    <ReactMarkdown remarkPlugins={QUIZ_REMARK_PLUGINS} rehypePlugins={QUIZ_REHYPE_PLUGINS}>
      {formatMathMarkdown(content)}
    </ReactMarkdown>
  </div>
);

export const ExamQuizCard: React.FC<ExamQuizCardProps> = ({
  quiz,
  onUpdateQuiz,
  onAskFollowUp,
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>(
    quiz.selectedAnswers || {}
  );
  const [submitted, setSubmitted] = useState<boolean>(Boolean(quiz.submitted));
  const [mode, setMode] = useState<'exam' | 'practice'>('exam');
  const [viewMode, setViewMode] = useState<'all' | 'single'>(
    quiz.questions.length > 6 ? 'single' : 'all'
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [revealedInPractice, setRevealedInPractice] = useState<Record<string, boolean>>({});
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Keep local state synchronized if parent updates quiz (e.g., from Firestore snapshot)
  React.useEffect(() => {
    setSelectedAnswers(quiz.selectedAnswers || {});
    setSubmitted(Boolean(quiz.submitted));
  }, [quiz.id, quiz.selectedAnswers, quiz.submitted]);

  const stats = useMemo(
    () => calculateExamQuizScore(quiz, selectedAnswers),
    [quiz, selectedAnswers]
  );

  const answeredCount = useMemo(
    () =>
      quiz.questions.reduce(
        (acc, q) => (typeof selectedAnswers[q.id] === 'number' ? acc + 1 : acc),
        0
      ),
    [quiz.questions, selectedAnswers]
  );

  const persistQuizState = (
    nextAnswers: Record<string, number>,
    nextSubmitted: boolean
  ) => {
    const nextStats = calculateExamQuizScore(quiz, nextAnswers);
    onUpdateQuiz?.({
      ...quiz,
      selectedAnswers: nextAnswers,
      submitted: nextSubmitted,
      score: nextSubmitted ? nextStats.score : undefined,
      correctCount: nextSubmitted ? nextStats.correctCount : undefined,
      wrongCount: nextSubmitted ? nextStats.wrongCount : undefined,
      unattemptedCount: nextSubmitted ? nextStats.unattemptedCount : undefined,
      submittedAt: nextSubmitted ? Date.now() : undefined,
    });
  };

  const handleSelectOption = (q: ExamQuizQuestion, optionIndex: number) => {
    if (submitted) return;
    if (mode === 'practice' && revealedInPractice[q.id]) return;

    const nextAnswers = { ...selectedAnswers, [q.id]: optionIndex };
    setSelectedAnswers(nextAnswers);

    if (mode === 'practice') {
      const nextRevealed = { ...revealedInPractice, [q.id]: true };
      setRevealedInPractice(nextRevealed);
      const allAnswered = quiz.questions.every((item) => typeof nextAnswers[item.id] === 'number');
      if (allAnswered) {
        setSubmitted(true);
        persistQuizState(nextAnswers, true);
        return;
      }
    }

    persistQuizState(nextAnswers, false);
  };

  const handleClearOption = (qId: string) => {
    if (submitted) return;
    if (mode === 'practice' && revealedInPractice[qId]) return;
    const nextAnswers = { ...selectedAnswers };
    delete nextAnswers[qId];
    setSelectedAnswers(nextAnswers);
    persistQuizState(nextAnswers, false);
  };

  const handleSubmitTest = () => {
    setSubmitted(true);
    persistQuizState(selectedAnswers, true);
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setSubmitted(false);
    setRevealedInPractice({});
    setActiveIndex(0);
    persistQuizState({}, false);
  };

  const handleDownloadPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const md = buildExamQuizPdfMarkdown({
        ...quiz,
        selectedAnswers,
        submitted,
      });
      const slug = quiz.examName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'competitive-exam';
      await downloadMarkdownAsPdf({
        title: quiz.title,
        content: md,
        filename: `${slug}-quiz.pdf`,
      });
    } catch (err) {
      console.error('Exam quiz PDF download error:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExplainMistakes = () => {
    if (!onAskFollowUp) return;
    const wrongQuestions = quiz.questions
      .map((q, idx) => ({ q, idx, picked: selectedAnswers[q.id] }))
      .filter((item) => typeof item.picked === 'number' && item.picked !== item.q.correctIndex);
    if (wrongQuestions.length === 0) return;

    const summary = wrongQuestions
      .map((item) => {
        const pickedLetter = String.fromCharCode(65 + (item.picked as number));
        const rightLetter = String.fromCharCode(65 + item.q.correctIndex);
        return `Q${item.idx + 1}: "${item.q.question.slice(0, 120)}" (I chose ${pickedLetter}, correct is ${rightLetter})`;
      })
      .join('; ');

    onAskFollowUp(
      `Explain clearly why I got these ${quiz.examName} questions wrong and how to solve each step-by-step: ${summary}`
    );
  };

  const handleMoreQuestions = () => {
    if (!onAskFollowUp) return;
    const askedTag = quiz.isPYQ
      ? `previous year questions actually asked in ${quiz.examName}`
      : `questions for ${quiz.examName}`;
    onAskFollowUp(
      `Create 5 more ${askedTag} (with 4 options, answers, and solutions) matching "${quiz.title}", covering fresh questions.`
    );
  };

  const practiceAnsweredCount = Object.keys(revealedInPractice).length;
  const showLivePracticeScore = mode === 'practice' && practiceAnsweredCount > 0 && !submitted;

  const visibleQuestions =
    viewMode === 'single'
      ? [quiz.questions[Math.min(activeIndex, quiz.questions.length - 1)]]
      : quiz.questions;

  const renderQuestion = (q: ExamQuizQuestion, qIndex: number) => {
    const picked = selectedAnswers[q.id];
    const isRevealed = submitted || (mode === 'practice' && Boolean(revealedInPractice[q.id]));
    const isCorrect = typeof picked === 'number' && picked === q.correctIndex;
    const metaParts = [q.askedIn, q.subject, q.topic, q.difficulty].filter(Boolean);

    return (
      <div
        key={q.id}
        className="rounded-xl border border-white/10 bg-[#121620] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400">
              <span className="font-semibold text-blue-300 tabular-nums">
                Question {qIndex + 1} of {quiz.questions.length}
              </span>
              {metaParts.map((m, i) => (
                <React.Fragment key={i}>
                  <span aria-hidden="true">·</span>
                  <span className={i === 0 && q.askedIn ? 'text-amber-300 font-medium' : ''}>{m}</span>
                </React.Fragment>
              ))}
            </div>
            <InlineMathMarkdown
              content={q.question}
              className="text-[15px] leading-relaxed text-neutral-100 font-medium"
            />
          </div>

          {!isRevealed && typeof picked === 'number' && (
            <button
              type="button"
              onClick={() => handleClearOption(q.id)}
              className="shrink-0 text-xs text-neutral-400 hover:text-white px-2.5 py-1 rounded-md border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
              title="Clear selection to leave unattempted"
            >
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {q.options.map((opt, optIdx) => {
            const letter = String.fromCharCode(65 + optIdx);
            const isSelected = picked === optIdx;
            const isRightOption = optIdx === q.correctIndex;

            let optionClasses =
              'border-white/10 bg-[#0b0e16] text-neutral-200 hover:border-blue-400/50 hover:bg-[#141b2a]';
            let letterClasses = 'border-white/15 bg-white/5 text-neutral-300';

            if (!isRevealed && isSelected) {
              optionClasses = 'border-blue-500 bg-blue-500/15 text-white';
              letterClasses = 'border-blue-400 bg-blue-500 text-white';
            } else if (isRevealed) {
              if (isRightOption) {
                optionClasses = 'border-emerald-500/70 bg-emerald-500/15 text-emerald-100';
                letterClasses = 'border-emerald-400 bg-emerald-500 text-black';
              } else if (isSelected && !isRightOption) {
                optionClasses = 'border-rose-500/70 bg-rose-500/15 text-rose-100';
                letterClasses = 'border-rose-400 bg-rose-500 text-white';
              } else {
                optionClasses = 'border-white/5 bg-[#090c12] text-neutral-500';
                letterClasses = 'border-white/10 bg-transparent text-neutral-500';
              }
            }

            return (
              <button
                key={optIdx}
                type="button"
                onClick={() => handleSelectOption(q, optIdx)}
                disabled={isRevealed}
                className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl border transition-colors ${optionClasses} ${
                  isRevealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-md border text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${letterClasses}`}
                >
                  {letter}
                </span>
                <div className="flex-1 min-w-0 text-sm leading-relaxed">
                  <InlineMathMarkdown content={opt} />
                </div>
                {isRevealed && isRightOption && (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" aria-label="Correct option" />
                )}
                {isRevealed && isSelected && !isRightOption && (
                  <X className="w-4 h-4 text-rose-400 shrink-0 mt-1" aria-label="Incorrect option" />
                )}
              </button>
            );
          })}
        </div>

        {isRevealed && (
          <div className="pt-3 border-t border-white/10 space-y-1.5 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {typeof picked !== 'number' ? (
                <span className="text-neutral-400">
                  Unattempted · Correct Answer: {String.fromCharCode(65 + q.correctIndex)}
                </span>
              ) : isCorrect ? (
                <span className="text-emerald-400 tabular-nums">
                  Correct (+{quiz.positiveMarks} marks)
                </span>
              ) : (
                <span className="text-rose-400 tabular-nums">
                  Incorrect ({quiz.negativeMarks > 0 ? `-${quiz.negativeMarks}` : '0'} marks) · Correct Answer:{' '}
                  {String.fromCharCode(65 + q.correctIndex)}
                </span>
              )}
            </div>
            <InlineMathMarkdown
              content={q.explanation}
              className="text-xs sm:text-[13px] leading-relaxed text-neutral-300"
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="my-4 rounded-2xl border border-white/12 bg-[#0b0e15] shadow-2xl overflow-hidden max-w-3xl">
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 border-b border-white/10 bg-[#10141f] flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-400 tabular-nums">
              <span className="text-blue-300 font-semibold">{quiz.examName}</span>
              <span aria-hidden="true">·</span>
              <span>{quiz.isPYQ ? 'Exam-Asked Questions (PYQs)' : 'Competitive Practice'}</span>
              <span aria-hidden="true">·</span>
              <span>{quiz.questions.length} Questions</span>
              <span aria-hidden="true">·</span>
              <span>
                +{quiz.positiveMarks} / {quiz.negativeMarks > 0 ? `-${quiz.negativeMarks}` : 'No negative'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-white leading-snug">
              {quiz.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher */}
            <div className="flex items-center p-1 rounded-lg bg-[#080b11] border border-white/10">
              <button
                type="button"
                onClick={() => setMode('exam')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'exam'
                    ? 'bg-blue-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Exam Mode
              </button>
              <button
                type="button"
                onClick={() => setMode('practice')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'practice'
                    ? 'bg-blue-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Practice Mode
              </button>
            </div>

            {quiz.questions.length > 1 && (
              <div className="flex items-center p-1 rounded-lg bg-[#080b11] border border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    viewMode === 'all'
                      ? 'bg-white/15 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('single')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    viewMode === 'single'
                      ? 'bg-white/15 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  One by One
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Question Jump Bar in Single View */}
        {viewMode === 'single' && quiz.questions.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {quiz.questions.map((q, idx) => {
              const picked = selectedAnswers[q.id];
              const isRevealed = submitted || (mode === 'practice' && Boolean(revealedInPractice[q.id]));
              const isRight = typeof picked === 'number' && picked === q.correctIndex;
              let btnStyle = 'border-white/10 bg-[#090c12] text-neutral-400 hover:text-white';
              if (idx === activeIndex) {
                btnStyle = 'border-blue-400 bg-blue-600 text-white';
              } else if (isRevealed && typeof picked === 'number') {
                btnStyle = isRight
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-rose-500/50 bg-rose-500/20 text-rose-300';
              } else if (typeof picked === 'number') {
                btnStyle = 'border-blue-500/50 bg-blue-500/20 text-blue-200';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-7 h-7 rounded-md border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${btnStyle}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Score Banner (Submitted or Live Practice) */}
      {(submitted || showLivePracticeScore) && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#121928] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs text-neutral-400">
              {submitted ? 'Final Score Report' : 'Live Practice Score'}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
              <span className="text-xl font-bold text-white">
                {stats.score} / {stats.maxScore}
              </span>
              <span className="text-sm font-medium text-blue-300">
                {stats.accuracyPercent}% Accuracy
              </span>
              <span className="text-xs text-neutral-300">
                {stats.correctCount} Correct · {stats.wrongCount} Wrong · {stats.unattemptedCount} Unattempted
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {submitted && stats.wrongCount > 0 && onAskFollowUp && (
              <button
                type="button"
                onClick={handleExplainMistakes}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Explain Mistakes
              </button>
            )}
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake
            </button>
          </div>
        </div>
      )}

      {/* Questions List */}
      <div className="p-4 sm:p-5 space-y-4">
        {visibleQuestions.map((q) => {
          const actualIndex = quiz.questions.findIndex((item) => item.id === q.id);
          return renderQuestion(q, actualIndex >= 0 ? actualIndex : 0);
        })}

        {viewMode === 'single' && quiz.questions.length > 1 && (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              disabled={activeIndex === 0}
              className="px-3.5 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-neutral-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => Math.min(quiz.questions.length - 1, prev + 1))
              }
              disabled={activeIndex >= quiz.questions.length - 1}
              className="px-3.5 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-neutral-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#10141f] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-neutral-400 tabular-nums">
          {submitted
            ? `Graded · ${answeredCount} of ${quiz.questions.length} answered`
            : `${answeredCount} of ${quiz.questions.length} answered`}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {isExportingPdf ? 'Saving PDF...' : 'Download PDF'}
          </button>

          {onAskFollowUp && (
            <button
              type="button"
              onClick={handleMoreQuestions}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              5 More Questions
            </button>
          )}

          {!submitted && (
            <button
              type="button"
              onClick={handleSubmitTest}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Submit &amp; Score
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
