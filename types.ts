
import { YouTubeVideoInfo } from './utils/youtube';
import { WebsiteInfo } from './utils/website';
import { NexaActionCard } from './utils/actionHub';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface GroundingSource {
  title?: string;
  uri?: string;
}

export interface ExamQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  subject?: string;
  topic?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  askedIn?: string;
}

export interface ExamQuizData {
  id: string;
  examName: string;
  title: string;
  isPYQ?: boolean;
  positiveMarks: number;
  negativeMarks: number;
  questions: ExamQuizQuestion[];
  selectedAnswers?: Record<string, number>;
  submitted?: boolean;
  score?: number;
  correctCount?: number;
  wrongCount?: number;
  unattemptedCount?: number;
  submittedAt?: number;
}

export interface MessagePart {
  text?: string;
  image?: string;
  audio?: string; // Base64 audio data
  youtube?: YouTubeVideoInfo;
  youtubeAlternates?: YouTubeVideoInfo[];
  website?: WebsiteInfo;
  actionCard?: NexaActionCard;
  examQuiz?: ExamQuizData;
  htmlFile?: {
    name: string;
    content: string;
  };
  pdfData?: {
    title: string;
    content: string;
  };
}

export interface Message {
  id: string;
  chatId?: string;
  userId?: string;
  role: MessageRole;
  parts: MessagePart[];
  sources?: GroundingSource[];
  timestamp: number;
  isGenerating?: boolean;
}

export enum AppMode {
  CHAT = 'CHAT',
  IMAGE = 'IMAGE',
  CODE = 'CODE',
  ADVICE = 'ADVICE',
  LIVE = 'LIVE'
}

export type SidebarTab = 'formulas' | 'plans' | 'chats';

export interface FormulaItem {
  id: string;
  uid?: string;
  title: string;
  formula: string;
  definition: string;
  variables?: string[];
  category: string;
  createdAt: number;
  updatedAt: number;
}

export type PlanCategory = 'roadmap' | 'timetable' | 'habit_tracker' | 'goal_map';

export interface PlanStep {
  id: string;
  label: string;
  done: boolean;
}

export interface PlanItem {
  id: string;
  uid?: string;
  title: string;
  type: PlanCategory;
  description: string;
  steps: PlanStep[];
  progress: number;
  targetDate?: string;
  createdAt: number;
  updatedAt: number;
}

