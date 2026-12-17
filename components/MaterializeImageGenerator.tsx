import React, { useMemo, useState } from 'react';
import {
  Image,
  Loader2,
  Download,
  X,
  Sparkles,
  RefreshCcw,
  PenTool,
  Code2,
  Eye,
} from 'lucide-react';
import {
  buildSvgPreviewHtml,
  downloadSvgAsPng,
  downloadTextFile,
  sanitizeSvgMarkup,
} from '../utils/actionHub';

interface MaterializeImageGeneratorProps {
  onClose: () => void;
  initialPrompt?: string;
}

const STYLE_PRESETS = [
  {
    id: 'photoreal',
    name: 'Cinematic Photorealism',
    vectorHint: 'editorial geometric composition, dramatic contrast, rich gradients',
    prompt: 'photorealistic, hyperrealistic, ultra-detailed, cinematic dramatic lighting, 8k resolution, shot on 35mm lens, depth of field',
  },
  {
    id: 'anime',
    name: 'Anime & Illustration',
    vectorHint: 'bold crisp cel-shaded vector linework, vibrant highlights, dynamic curves',
    prompt: 'gorgeous modern anime style illustration, masterfully hand-drawn, digital art, crisp line art, vibrant atmospheric colors, key visual',
  },
  {
    id: 'cyber',
    name: 'Cyberpunk Neon',
    vectorHint: 'futuristic dark grid, glowing cyan and magenta neon vector strokes',
    prompt: 'cyberpunk aesthetic, retro-futuristic vaporwave elements, glowing neon lights, holographic reflections, pink and cyan color palette, moody rain-slicked city streets',
  },
  {
    id: 'diagram',
    name: 'Technical Diagram / Infographic',
    vectorHint: 'clean labeled architecture diagram, crisp boxes, connectors, balanced layout',
    prompt: 'clean technical architectural illustration, crisp minimal infographic style, sharp labeled geometry',
  },
  {
    id: 'watercolor',
    name: 'Dreamy Watercolor',
    vectorHint: 'soft layered translucent vector gradients, organic fluid shapes',
    prompt: 'soft watercolor painting, dreamy color washes, delicate paper textures, hand-painted fine art, warm color bleeding, whimsical',
  },
  {
    id: 'logo',
    name: 'Minimalist Brand / Logo',
    vectorHint: 'precision minimalist logo mark, clean bezier curves, studio balance',
    prompt: 'minimalist modern vector emblem logo design, crisp geometric precision, balanced negative space',
  },
];

const ASPECT_RATIOS = [
  { id: '1:1', name: 'Square (1:1)', label: '1:1', vectorSize: '1000x1000' },
  { id: '16:9', name: 'Widescreen (16:9)', label: '16:9', vectorSize: '1280x720' },
  { id: '9:16', name: 'Portrait (9:16)', label: '9:16', vectorSize: '720x1280' },
  { id: '4:3', name: 'Classic (4:3)', label: '4:3', vectorSize: '1200x900' },
];

export const MaterializeImageGenerator: React.FC<MaterializeImageGeneratorProps> = ({
  onClose,
  initialPrompt = '',
}) => {
  const [studioMode, setStudioMode] = useState<'vector' | 'raster'>('vector');
  const [prompt, setPrompt] = useState(initialPrompt);
  const [selectedRatio, setSelectedRatio] = useState('1:1');
  const [selectedStyle, setSelectedStyle] = useState('diagram');
  const [isGenerating, setIsGenerating] = useState(false);

  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [generatedSvg, setGeneratedSvg] = useState<string | null>(null);
  const [svgViewMode, setSvgViewMode] = useState<'preview' | 'code'>('preview');
  const [error, setError] = useState<string | null>(null);

  const svgPreviewHtml = useMemo(
    () => (generatedSvg ? buildSvgPreviewHtml(generatedSvg) : null),
    [generatedSvg]
  );

  const runVectorGenerate = async (overridePrompt?: string) => {
    const activePrompt = (overridePrompt ?? prompt).trim();
    if (!activePrompt) return;

    setIsGenerating(true);
    setError(null);
    setGeneratedSvg(null);
    setGeneratedImage(null);
    setSvgViewMode('preview');

    const preset = STYLE_PRESETS.find((p) => p.id === selectedStyle);
    const ratioMeta = ASPECT_RATIOS.find((r) => r.id === selectedRatio);

    try {
      const res = await fetch('/api/svg/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: activePrompt,
          style: preset ? `${preset.name} (${preset.vectorHint})` : undefined,
          aspectRatio: ratioMeta ? `${ratioMeta.label} (${ratioMeta.vectorSize})` : '1:1',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not create SVG illustration.');
        return;
      }

      const cleanSvg = sanitizeSvgMarkup(data?.svg || '');
      if (!cleanSvg) {
        setError('Generated vector output was incomplete. Please try rephrasing.');
        return;
      }
      setGeneratedSvg(cleanSvg);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate vector illustration.');
    } finally {
      setIsGenerating(false);
    }
  };

  const runRasterGenerate = async () => {
    if (!prompt.trim()) return;

    setIsGenerating(true);
    setError(null);
    setGeneratedImage(null);
    setGeneratedSvg(null);

    const preset = STYLE_PRESETS.find((p) => p.id === selectedStyle);
    const enhancedPrompt = preset ? `${prompt.trim()}, ${preset.prompt}` : prompt.trim();

    try {
      const res = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: enhancedPrompt,
          aspectRatio: selectedRatio,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Failed to materialize raster image.');
        return;
      }

      const { image: base64Image } = await res.json();
      if (!base64Image) {
        setError('No image data was returned.');
        return;
      }

      setGeneratedImage(base64Image);
    } catch (err: any) {
      setError(err?.message || 'Failed to materialize visual matter.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleMaterialize = async () => {
    if (studioMode === 'vector') {
      await runVectorGenerate();
    } else {
      await runRasterGenerate();
    }
  };

  const handleDownloadRaster = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = `data:image/jpeg;base64,${generatedImage}`;
    link.download = `nexa-art-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadSvg = () => {
    if (!generatedSvg) return;
    downloadTextFile(`nexa-vector-${Date.now()}.svg`, generatedSvg, 'image/svg+xml;charset=utf-8');
  };

  const handleDownloadPng = async () => {
    if (!generatedSvg) return;
    try {
      await downloadSvgAsPng(generatedSvg, `nexa-vector-${Date.now()}`);
    } catch (err: any) {
      setError(err?.message || 'Could not export PNG.');
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="relative w-full max-w-4xl bg-[#0b1018] border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Materializer"
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer"
        >
          <X size={20} />
        </button>

        {/* Left Controls */}
        <div className="w-full md:w-1/2 p-6 sm:p-7 border-b md:border-b-0 md:border-r border-white/10 space-y-5 overflow-y-auto max-h-[48vh] md:max-h-[90vh] custom-scrollbar">
          <div className="flex items-center gap-3 pr-8">
            <div className="p-2.5 bg-indigo-600/20 border border-indigo-500/30 rounded-xl">
              {studioMode === 'vector' ? (
                <PenTool className="text-indigo-400" size={20} />
              ) : (
                <Sparkles className="text-indigo-400" size={20} />
              )}
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight">Nexa Visual Studio</h2>
              <p className="text-neutral-400 text-[11px]">
                {studioMode === 'vector'
                  ? 'Free-Tier SVG illustrations, logos & diagrams (SVG / PNG export)'
                  : 'Raster image generation mode'}
              </p>
            </div>
          </div>

          {/* Segmented Engine Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setStudioMode('vector');
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                studioMode === 'vector'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <PenTool size={14} />
              <span>Vector Studio (Free)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStudioMode('raster');
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                studioMode === 'raster'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Sparkles size={14} />
              <span>Raster AI</span>
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-neutral-400 text-[10px] font-bold uppercase tracking-widest pl-1">
                Describe Vision
              </label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  studioMode === 'vector'
                    ? "Describe a diagram, logo, poster, or clean vector illustration (e.g. 'Carnot cycle thermodynamics diagram' or 'Modern minimalist eagle logo')"
                    : "Describe the scene to generate..."
                }
                className="w-full h-24 bg-white/5 border border-white/10 rounded-xl p-3 text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all resize-none text-xs leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-neutral-400 text-[10px] font-bold uppercase tracking-widest pl-1">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-4 gap-2">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio.id}
                    type="button"
                    onClick={() => setSelectedRatio(ratio.id)}
                    className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${
                      selectedRatio === ratio.id
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold'
                        : 'bg-white/5 border-transparent text-neutral-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] tabular-nums">{ratio.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-neutral-400 text-[10px] font-bold uppercase tracking-widest pl-1">
                Aesthetic Style
              </label>
              <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                {STYLE_PRESETS.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => setSelectedStyle(style.id)}
                    className={`py-2 px-3 rounded-xl border text-left transition-all flex flex-col justify-center cursor-pointer ${
                      selectedStyle === style.id
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold'
                        : 'bg-white/5 border-transparent text-neutral-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] leading-tight font-semibold">{style.name}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleMaterialize}
              disabled={isGenerating || !prompt.trim()}
              className={`w-full py-3 rounded-xl font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                isGenerating || !prompt.trim()
                  ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                  : studioMode === 'vector'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-900/30'
                  : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-900/30'
              }`}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="animate-spin text-white" size={16} />
                  <span>{studioMode === 'vector' ? 'Crafting Vector Art...' : 'Generating Image...'}</span>
                </>
              ) : (
                <>
                  {studioMode === 'vector' ? <PenTool size={15} /> : <Sparkles size={15} />}
                  <span>{studioMode === 'vector' ? 'Generate Free Vector SVG' : 'Generate Raster Art'}</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-3 bg-red-950/40 border border-red-500/25 rounded-xl text-red-300 text-xs leading-relaxed space-y-2">
              <p>{error}</p>
              {studioMode === 'raster' && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioMode('vector');
                    setError(null);
                    void runVectorGenerate(prompt);
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Switch to Free Vector Studio Instead
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Canvas */}
        <div className="w-full md:w-1/2 p-6 sm:p-7 flex flex-col justify-center items-center bg-[#06090f] min-h-[300px] md:min-h-[460px] relative overflow-hidden">
          {isGenerating ? (
            <div className="text-center space-y-4">
              <div className="w-14 h-14 rounded-full border-2 border-indigo-500/30 border-t-indigo-500 animate-spin mx-auto flex items-center justify-center" />
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  {studioMode === 'vector' ? 'Synthesizing Crisp Vector Geometry' : 'Synthesizing Raster Canvas'}
                </div>
                <div className="text-[11px] text-neutral-500">Preparing clean artwork preview...</div>
              </div>
            </div>
          ) : generatedSvg && svgPreviewHtml ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Free-Tier Vector Ready
                </span>
                <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setSvgViewMode('preview')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      svgViewMode === 'preview' ? 'bg-emerald-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Eye size={12} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSvgViewMode('code')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      svgViewMode === 'code' ? 'bg-sky-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Code2 size={12} />
                    <span>SVG Code</span>
                  </button>
                </div>
              </div>

              {svgViewMode === 'preview' ? (
                <iframe
                  title="Generated SVG Art"
                  srcDoc={svgPreviewHtml}
                  sandbox=""
                  className="w-full h-[310px] rounded-2xl border border-white/10 bg-[#070a10]"
                />
              ) : (
                <pre className="w-full h-[310px] overflow-auto rounded-2xl border border-white/10 bg-[#0a0f18] p-3 text-[11px] text-sky-200 font-mono custom-scrollbar">
                  {generatedSvg}
                </pre>
              )}

              <div className="flex flex-wrap gap-2 justify-center">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="px-3.5 py-2 bg-white text-black hover:bg-neutral-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download SVG</span>
                </button>
                <button
                  type="button"
                  onClick={handleMaterialize}
                  className="px-3.5 py-2 bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCcw size={13} />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>
          ) : generatedImage ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-4">
              <div className="relative group/canvas max-h-[320px] max-w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-[#070707] flex items-center justify-center">
                <img
                  src={`data:image/jpeg;base64,${generatedImage}`}
                  alt="Materialized Vision"
                  className="max-h-[300px] object-contain select-none"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="flex gap-2 w-full max-w-xs justify-center">
                <button
                  type="button"
                  onClick={handleDownloadRaster}
                  className="px-4 py-2 bg-white text-black hover:bg-neutral-100 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download Art</span>
                </button>
                <button
                  type="button"
                  onClick={handleMaterialize}
                  className="px-4 py-2 bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <RefreshCcw size={13} />
                  <span>Rematerialize</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-3 p-6 text-neutral-500">
              <Image size={38} className="mx-auto text-neutral-700" />
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                  Canvas Ready
                </div>
                <p className="text-xs text-neutral-500 max-w-xs">
                  Use Free Vector Studio for diagrams, logos, and illustrations with crisp SVG & PNG downloads.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
