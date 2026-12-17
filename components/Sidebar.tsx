import React, { useState, useMemo } from 'react';
import { FirebaseUser } from '../firebase';
import { FormulaItem, PlanCategory, PlanItem, SidebarTab } from '../types';
import {
  Calculator,
  Check,
  CheckSquare,
  Copy,
  Download,
  Layers,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';

interface ChatSession {
  id: string;
  title?: string;
  createdAt: number;
  lastUpdatedAt: number;
}

interface SidebarProps {
  isOpen: boolean;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  user: FirebaseUser | null;
  chatSessions: ChatSession[];
  activeMission: { title: string; progress: number; nextStep: string } | null;
  onUpdateMission: (mission: any) => void;
  currentChatId: string;
  onClose: () => void;
  onClearChat: () => void;
  onDeleteHistory: () => void;
  onLogin: () => void;
  isLoggingIn?: boolean;
  onLogout: () => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onExportChat: (chatId: string) => void;
  onExportAll: () => void;
  isCreatorVerified?: boolean;
  onOpenCreatorTerminal?: () => void;

  // Formula Studio props
  formulas: FormulaItem[];
  onAddFormula: (formula: Omit<FormulaItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onDeleteFormula: (id: string) => void;
  onAskNexaForFormula: (prompt: string) => Promise<void>;

  // Multi-Plan Studio props
  plans: PlanItem[];
  onAddPlan: (plan: Omit<PlanItem, 'id' | 'createdAt' | 'updatedAt' | 'progress'>) => void;
  onTogglePlanStep: (planId: string, stepId: string) => void;
  onDeletePlan: (planId: string) => void;
  onAskNexaForPlan: (prompt: string, type: PlanCategory) => Promise<void>;
}

const Sidebar: React.FC<SidebarProps> = React.memo(({
  isOpen,
  activeTab,
  onTabChange,
  user,
  chatSessions,
  activeMission,
  currentChatId,
  onClose,
  onClearChat,
  onDeleteHistory,
  onLogin,
  isLoggingIn,
  onLogout,
  onSelectChat,
  onDeleteChat,
  onExportChat,
  onExportAll,
  isCreatorVerified,
  onOpenCreatorTerminal,
  formulas,
  onAddFormula,
  onDeleteFormula,
  onAskNexaForFormula,
  plans,
  onAddPlan,
  onTogglePlanStep,
  onDeletePlan,
  onAskNexaForPlan,
}) => {
  // Formula Studio local state
  const [formulaSearch, setFormulaSearch] = useState('');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'ai' | 'manual'>('ai');
  const [aiFormulaPrompt, setAiFormulaPrompt] = useState('');
  const [isGeneratingFormula, setIsGeneratingFormula] = useState(false);
  const [formulaError, setFormulaError] = useState<string | null>(null);

  const [manualTitle, setManualTitle] = useState('');
  const [manualFormula, setManualFormula] = useState('');
  const [manualDefinition, setManualDefinition] = useState('');
  const [manualVariables, setManualVariables] = useState('');
  const [manualCategory, setManualCategory] = useState('Math');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedFullId, setCopiedFullId] = useState<string | null>(null);

  // Plan Studio local state
  const [planFilter, setPlanFilter] = useState<'all' | PlanCategory>('all');
  const [isPlanComposerOpen, setIsPlanComposerOpen] = useState(false);
  const [planPrompt, setPlanPrompt] = useState('');
  const [planType, setPlanType] = useState<PlanCategory>('roadmap');
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [manualPlanTitle, setManualPlanTitle] = useState('');
  const [manualPlanSteps, setManualPlanSteps] = useState('');
  const [planComposerMode, setPlanComposerMode] = useState<'ai' | 'manual'>('ai');

  const filteredFormulas = useMemo(() => {
    const q = formulaSearch.trim().toLowerCase();
    if (!q) return formulas;
    return formulas.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.formula.toLowerCase().includes(q) ||
        f.definition.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [formulas, formulaSearch]);

  const filteredPlans = useMemo(() => {
    if (planFilter === 'all') return plans;
    return plans.filter((p) => p.type === planFilter);
  }, [plans, planFilter]);

  const handleCopyFormula = async (item: FormulaItem) => {
    try {
      await navigator.clipboard.writeText(item.formula);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const handleCopyWithDefinition = async (item: FormulaItem) => {
    const varsText =
      item.variables && item.variables.length > 0
        ? `\nVariables:\n${item.variables.map((v) => `- ${v}`).join('\n')}`
        : '';
    const fullText = `${item.title} (${item.category})\nFormula: ${item.formula}\nDefinition: ${item.definition}${varsText}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedFullId(item.id);
      setTimeout(() => setCopiedFullId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const handleAiFormulaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiFormulaPrompt.trim() || isGeneratingFormula) return;
    setIsGeneratingFormula(true);
    setFormulaError(null);
    try {
      await onAskNexaForFormula(aiFormulaPrompt.trim());
      setAiFormulaPrompt('');
      setIsComposerOpen(false);
    } catch (err: any) {
      setFormulaError(err?.message || 'Could not generate formula');
    } finally {
      setIsGeneratingFormula(false);
    }
  };

  const handleManualFormulaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() || !manualFormula.trim()) return;
    const vars = manualVariables
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    onAddFormula({
      title: manualTitle.trim(),
      formula: manualFormula.trim(),
      definition: manualDefinition.trim() || 'Custom user formula.',
      variables: vars,
      category: manualCategory,
    });
    setManualTitle('');
    setManualFormula('');
    setManualDefinition('');
    setManualVariables('');
    setIsComposerOpen(false);
  };

  const handleAiPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planPrompt.trim() || isGeneratingPlan) return;
    setIsGeneratingPlan(true);
    setPlanError(null);
    try {
      await onAskNexaForPlan(planPrompt.trim(), planType);
      setPlanPrompt('');
      setIsPlanComposerOpen(false);
    } catch (err: any) {
      setPlanError(err?.message || 'Could not generate plan');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleManualPlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPlanTitle.trim()) return;
    const steps = manualPlanSteps
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label, idx) => ({
        id: `step-${Date.now()}-${idx}`,
        label,
        done: false,
      }));
    onAddPlan({
      title: manualPlanTitle.trim(),
      type: planType,
      description: 'Custom execution plan.',
      steps: steps.length > 0 ? steps : [{ id: `step-${Date.now()}-0`, label: 'Start first milestone', done: false }],
    });
    setManualPlanTitle('');
    setManualPlanSteps('');
    setIsPlanComposerOpen(false);
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] md:hidden transition-opacity ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      <aside
        className={`fixed md:relative top-0 left-0 h-full bg-[#111218] border-r border-white/10 z-[70] flex flex-col transition-all duration-300 shrink-0 ${
          isOpen ? 'w-80 sm:w-[340px] translate-x-0' : 'w-0 -translate-x-full overflow-hidden border-none'
        }`}
      >
        {/* Top Controls + Tabs */}
        <div className="p-3.5 border-b border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={onClearChat}
              className="flex-1 py-2 px-3 bg-white/5 hover:bg-white/10 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-between border border-white/10 whitespace-nowrap"
            >
              <span>New Soul Sync</span>
              <Plus className="w-4 h-4 text-blue-400" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/5 transition-colors"
              title="Collapse Sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tab Segmented Switch */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-black/40 rounded-lg border border-white/10">
            <button
              onClick={() => onTabChange('formulas')}
              className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'formulas'
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Formulas</span>
            </button>
            <button
              onClick={() => onTabChange('plans')}
              className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'plans'
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Plans</span>
            </button>
            <button
              onClick={() => onTabChange('chats')}
              className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'chats'
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chats</span>
            </button>
          </div>
        </div>

        {/* TAB 1: FORMULA STUDIO */}
        {activeTab === 'formulas' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold text-white">Formula Studio</h2>
                  <p className="text-[11px] text-neutral-400">
                    Written formulas &amp; definitions · <span className="font-mono tabular-nums">{formulas.length}</span> saved
                  </p>
                </div>
                <button
                  onClick={() => setIsComposerOpen((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Write</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formulaSearch}
                  onChange={(e) => setFormulaSearch(e.target.value)}
                  placeholder="Search formulas or definitions..."
                  className="w-full bg-black/40 border border-white/10 focus:border-blue-500/50 rounded-lg py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-neutral-500 outline-none"
                />
              </div>

              {isComposerOpen && (
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-white/5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setComposerMode('ai')}
                      className={`py-1 rounded text-[11px] font-semibold transition-colors ${
                        composerMode === 'ai' ? 'bg-blue-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Ask Nexa
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerMode('manual')}
                      className={`py-1 rounded text-[11px] font-semibold transition-colors ${
                        composerMode === 'manual' ? 'bg-blue-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Manual
                    </button>
                  </div>

                  {composerMode === 'ai' ? (
                    <form onSubmit={handleAiFormulaSubmit} className="space-y-2">
                      <input
                        type="text"
                        value={aiFormulaPrompt}
                        onChange={(e) => setAiFormulaPrompt(e.target.value)}
                        placeholder="e.g., Quadratic equation, Compound interest, VLOOKUP..."
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-blue-500"
                      />
                      {formulaError && <p className="text-[11px] text-red-400">{formulaError}</p>}
                      <button
                        type="submit"
                        disabled={isGeneratingFormula || !aiFormulaPrompt.trim()}
                        className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isGeneratingFormula ? 'Writing Formula...' : 'Write Formula & Definition'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleManualFormulaSubmit} className="space-y-2">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={manualTitle}
                          onChange={(e) => setManualTitle(e.target.value)}
                          placeholder="Formula Title"
                          className="flex-1 bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 outline-none"
                          required
                        />
                        <select
                          value={manualCategory}
                          onChange={(e) => setManualCategory(e.target.value)}
                          className="bg-neutral-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-neutral-200 outline-none"
                        >
                          <option value="Math">Math</option>
                          <option value="Physics">Physics</option>
                          <option value="Chemistry">Chemistry</option>
                          <option value="Finance">Finance</option>
                          <option value="Excel">Excel</option>
                          <option value="Code">Code</option>
                          <option value="General">General</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={manualFormula}
                        onChange={(e) => setManualFormula(e.target.value)}
                        placeholder="Formula (e.g., E = mc²)"
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-blue-300 placeholder:text-neutral-500 outline-none"
                        required
                      />
                      <textarea
                        value={manualDefinition}
                        onChange={(e) => setManualDefinition(e.target.value)}
                        placeholder="Written definition / explanation..."
                        rows={2}
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 outline-none resize-none"
                      />
                      <textarea
                        value={manualVariables}
                        onChange={(e) => setManualVariables(e.target.value)}
                        placeholder="Variables (one per line, e.g., E = Energy)"
                        rows={2}
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 outline-none resize-none"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                      >
                        Save to Sidebar
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-3">
              {filteredFormulas.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2 border border-dashed border-white/10 rounded-xl">
                  <Calculator className="w-7 h-7 text-neutral-600 mx-auto" />
                  <p className="text-xs font-semibold text-neutral-300">No formulas written yet</p>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    Tell Nexa in chat or Live Voice: &ldquo;Write the formula for...&rdquo; and it will appear here with its written definition ready to copy.
                  </p>
                </div>
              ) : (
                filteredFormulas.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-white truncate">{item.title}</h3>
                        <p className="text-[11px] text-neutral-400">
                          {item.category} · <span className="font-mono tabular-nums">{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </p>
                      </div>
                      <button
                        onClick={() => onDeleteFormula(item.id)}
                        className="p-1 text-neutral-500 hover:text-red-400 transition-colors shrink-0"
                        title="Remove formula"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Formula Expression */}
                    <div className="p-2.5 rounded-lg bg-black/60 border border-white/10 font-mono text-xs text-blue-300 break-words select-all">
                      {item.formula}
                    </div>

                    {/* Written Definition */}
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-neutral-400">Written Definition</p>
                      <p className="text-xs text-neutral-200 leading-relaxed">{item.definition}</p>
                    </div>

                    {/* Variables Breakdown */}
                    {item.variables && item.variables.length > 0 && (
                      <ul className="space-y-0.5 pt-1 border-t border-white/5">
                        {item.variables.map((v, idx) => (
                          <li key={idx} className="text-[11px] text-neutral-400 font-mono leading-snug">
                            • {v}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Copy Actions */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleCopyFormula(item)}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
                          copiedId === item.id
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-blue-600/15 hover:bg-blue-600/25 border-blue-500/30 text-blue-300'
                        }`}
                      >
                        {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === item.id ? 'Copied' : 'Copy Formula'}</span>
                      </button>
                      <button
                        onClick={() => handleCopyWithDefinition(item)}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 border transition-colors whitespace-nowrap ${
                          copiedFullId === item.id
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                        }`}
                        title="Copy formula with written definition"
                      >
                        {copiedFullId === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedFullId === item.id ? 'Copied All' : 'All'}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MULTI-PLAN STUDIO */}
        {activeTab === 'plans' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold text-white">Plans &amp; Roadmaps</h2>
                  <p className="text-[11px] text-neutral-400">
                    Active plans · <span className="font-mono tabular-nums">{plans.length}</span> tracked
                  </p>
                </div>
                <button
                  onClick={() => setIsPlanComposerOpen((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Plan</span>
                </button>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'roadmap', label: 'Roadmap' },
                    { id: 'timetable', label: 'Timetable' },
                    { id: 'habit_tracker', label: 'Habits' },
                    { id: 'goal_map', label: 'Goals' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setPlanFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      planFilter === tab.id
                        ? 'bg-white/15 text-white'
                        : 'text-neutral-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {isPlanComposerOpen && (
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-white/5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPlanComposerMode('ai')}
                      className={`py-1 rounded text-[11px] font-semibold transition-colors ${
                        planComposerMode === 'ai' ? 'bg-blue-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Ask Nexa
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanComposerMode('manual')}
                      className={`py-1 rounded text-[11px] font-semibold transition-colors ${
                        planComposerMode === 'manual' ? 'bg-blue-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Manual
                    </button>
                  </div>

                  <select
                    value={planType}
                    onChange={(e) => setPlanType(e.target.value as PlanCategory)}
                    className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-neutral-200 outline-none"
                  >
                    <option value="roadmap">Roadmap</option>
                    <option value="timetable">Timetable / Daily Schedule</option>
                    <option value="habit_tracker">Habit Tracker</option>
                    <option value="goal_map">Goal Map</option>
                  </select>

                  {planComposerMode === 'ai' ? (
                    <form onSubmit={handleAiPlanSubmit} className="space-y-2">
                      <input
                        type="text"
                        value={planPrompt}
                        onChange={(e) => setPlanPrompt(e.target.value)}
                        placeholder="e.g., 30-day DSA study plan, Morning workout routine..."
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-blue-500"
                      />
                      {planError && <p className="text-[11px] text-red-400">{planError}</p>}
                      <button
                        type="submit"
                        disabled={isGeneratingPlan || !planPrompt.trim()}
                        className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isGeneratingPlan ? 'Building Plan...' : 'Build Plan with Nexa'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleManualPlanSubmit} className="space-y-2">
                      <input
                        type="text"
                        value={manualPlanTitle}
                        onChange={(e) => setManualPlanTitle(e.target.value)}
                        placeholder="Plan title"
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 outline-none"
                        required
                      />
                      <textarea
                        value={manualPlanSteps}
                        onChange={(e) => setManualPlanSteps(e.target.value)}
                        placeholder="Steps (one per line)"
                        rows={3}
                        className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500 outline-none resize-none"
                      />
                      <button
                        type="submit"
                        className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                      >
                        Create Plan
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-3">
              {filteredPlans.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2 border border-dashed border-white/10 rounded-xl">
                  <Layers className="w-7 h-7 text-neutral-600 mx-auto" />
                  <p className="text-xs font-semibold text-neutral-300">No plans in this category</p>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    Create multiple roadmaps, timetables, habit trackers, or ask Nexa to build a plan for you.
                  </p>
                </div>
              ) : (
                filteredPlans.map((plan) => (
                  <div key={plan.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-white truncate">{plan.title}</h3>
                        <p className="text-[11px] text-neutral-400">
                          {plan.type.replace('_', ' ')} · <span className="font-mono tabular-nums text-blue-400">{plan.progress}%</span>
                          {plan.targetDate ? ` · ${plan.targetDate}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => onDeletePlan(plan.id)}
                        className="p-1 text-neutral-500 hover:text-red-400 transition-colors shrink-0"
                        title="Delete plan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 transition-all duration-300"
                        style={{ width: `${plan.progress}%` }}
                      />
                    </div>

                    {plan.description && (
                      <p className="text-[11px] text-neutral-400 leading-snug">{plan.description}</p>
                    )}

                    <div className="space-y-1.5 pt-1">
                      {plan.steps.map((step) => (
                        <button
                          key={step.id}
                          onClick={() => onTogglePlanStep(plan.id, step.id)}
                          className="w-full text-left flex items-start gap-2 py-1 px-1.5 rounded-lg hover:bg-white/5 transition-colors group"
                        >
                          {step.done ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`text-xs leading-snug ${
                              step.done ? 'line-through text-neutral-500' : 'text-neutral-200'
                            }`}
                          >
                            {step.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CHATS & MISSIONS */}
        {activeTab === 'chats' && (
          <div className="flex-1 flex flex-col min-h-0">
            {activeMission && (
              <div className="p-3.5 border-b border-white/10 space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-indigo-300">Active Mission</span>
                  <span className="text-[11px] font-mono tabular-nums text-neutral-400">{activeMission.progress}%</span>
                </div>
                <p className="text-xs font-bold text-white truncate">{activeMission.title}</p>
                <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-500"
                    style={{ width: `${activeMission.progress}%` }}
                  />
                </div>
                <p className="text-[11px] text-neutral-400 italic truncate">&ldquo;{activeMission.nextStep}&rdquo;</p>
              </div>
            )}

            {isCreatorVerified && onOpenCreatorTerminal && (
              <div className="px-3.5 pt-3 shrink-0">
                <button
                  onClick={onOpenCreatorTerminal}
                  className="w-full py-2 px-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-lg font-semibold text-xs transition-colors flex items-center justify-between border border-amber-500/20"
                >
                  <span>Architect Console</span>
                  <span className="font-mono text-[10px] text-amber-400">3010</span>
                </button>
              </div>
            )}

            <nav className="flex-1 px-3 py-3 overflow-y-auto custom-scrollbar space-y-3">
              {!user && (
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-center space-y-2.5">
                  <p className="text-xs text-neutral-400">Sign in to sync chat history, formulas, and plans across devices.</p>
                  <button
                    onClick={onLogin}
                    disabled={isLoggingIn}
                    className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors"
                  >
                    {isLoggingIn ? 'Syncing...' : 'Sign in with Google'}
                  </button>
                </div>
              )}

              <div className="space-y-1">
                {chatSessions.length > 0 ? (
                  chatSessions.map((session) => (
                    <div
                      key={session.id}
                      onClick={() => onSelectChat(session.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg transition-colors group flex items-center justify-between cursor-pointer ${
                        currentChatId === session.id
                          ? 'bg-white/10 text-white'
                          : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-xs font-medium truncate">
                          {session.title || `Sync ${new Date(session.createdAt).toLocaleDateString()}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        {user && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onExportChat(session.id);
                            }}
                            className="p-1 text-neutral-500 hover:text-blue-400 transition-colors"
                            title="Export Chat"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteChat(session.id);
                          }}
                          className="p-1 text-neutral-500 hover:text-red-400 transition-colors"
                          title="Delete Chat"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-10 text-center text-neutral-500 text-xs">No saved chats yet</div>
                )}
              </div>
            </nav>

            {chatSessions.length > 0 && (
              <div className="px-3.5 py-2 border-t border-white/10 flex items-center gap-2 shrink-0">
                {user && (
                  <button
                    onClick={onExportAll}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 text-[11px] font-semibold transition-colors"
                  >
                    Export All
                  </button>
                )}
                <button
                  onClick={onDeleteHistory}
                  className={`${user ? '' : 'flex-1 '}py-1.5 px-2.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-[11px] font-semibold transition-colors`}
                >
                  Clear All
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer Account Strip */}
        <div className="p-3.5 border-t border-white/10 bg-[#0d0e13] shrink-0">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'User')}&background=2563eb&color=fff`}
                  alt={user.displayName || 'User'}
                  className="w-7 h-7 rounded-full border border-white/10 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <p className="text-xs text-white font-semibold truncate">{user.displayName || 'User'}</p>
                  <p className="text-[10px] text-neutral-400 truncate">{user.email}</p>
                </div>
              </div>
              <button
                onClick={onLogout}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-neutral-400 hover:text-red-400 hover:bg-white/5 transition-colors shrink-0"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              onClick={onLogin}
              disabled={isLoggingIn}
              className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <span>{isLoggingIn ? 'Connecting Profile...' : 'Sync Neural Profile (Google)'}</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
});

export default Sidebar;
