export const NEXA_UI_ACTION_EVENT = 'nexa:ui-action';
export const NEXA_SIRI_HUD_EVENT = 'nexa:siri-hud';

export interface SiriHudPayload {
  id: number;
  ok: boolean;
  title: string;
  detail?: string;
}

export interface UIActionResult {
  ok: boolean;
  action: 'click' | 'type' | 'type_and_submit' | 'clear';
  label: string;
  reason?: string;
}

export function emitSiriHud(ok: boolean, title: string, detail?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SiriHudPayload>(NEXA_SIRI_HUD_EVENT, {
        detail: { id: Date.now() + Math.random(), ok, title, detail },
      })
    );
  }
}

const TARGET_SYNONYMS: Array<{ patterns: RegExp[]; targetIds: string[]; label: string }> = [
  {
    patterns: [/\b(?:yt|youtube)\s*(?:full\s*screen|fullscreen|maximize)\b/i],
    targetIds: ['youtube-fullscreen'],
    label: 'YouTube Fullscreen Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:small\s*screen|mini\s*player|mini\s*screen|pip)\b/i],
    targetIds: ['youtube-smallscreen'],
    label: 'YouTube Small Screen Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:open\s*)?tab\b|\bopen\s*yt\b|\byt\s*tab\b/i],
    targetIds: ['youtube-open-yt'],
    label: 'Open YouTube Tab',
  },
  {
    patterns: [/\b(?:yt|youtube)?\s*skip\s*ads?\b/i],
    targetIds: ['youtube-skip-ad'],
    label: 'YouTube Skip Ad Button',
  },
  {
    patterns: [/\b(?:yt|youtube)?\s*(?:forward|fast\s*forward|\+2\s*m|2\s*min\s*forward)\b/i],
    targetIds: ['youtube-seek-forward'],
    label: 'YouTube Seek Forward (+2m)',
  },
  {
    patterns: [/\b(?:yt|youtube)?\s*(?:backward|back\s*2\s*min|rewind|-2\s*m|2\s*min\s*back)\b/i],
    targetIds: ['youtube-seek-backward'],
    label: 'YouTube Seek Backward (-2m)',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:play|resume)\b/i],
    targetIds: ['youtube-play'],
    label: 'YouTube Play Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*pause\b/i],
    targetIds: ['youtube-pause'],
    label: 'YouTube Pause Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*stop\b/i],
    targetIds: ['youtube-stop'],
    label: 'YouTube Stop Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:rerun|restart|replay)\b/i],
    targetIds: ['youtube-rerun'],
    label: 'YouTube Rerun Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:mute|unmute)\b/i],
    targetIds: ['youtube-mute'],
    label: 'YouTube Mute/Unmute Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:volume\s*up|increase\s*volume|vol\s*\+)\b/i],
    targetIds: ['youtube-vol-up'],
    label: 'YouTube Volume Up Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:volume\s*down|decrease\s*volume|vol\s*-)\b/i],
    targetIds: ['youtube-vol-down'],
    label: 'YouTube Volume Down Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*zoom\s*in\b/i],
    targetIds: ['youtube-zoom-in'],
    label: 'YouTube Zoom In Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*zoom\s*out\b/i],
    targetIds: ['youtube-zoom-out'],
    label: 'YouTube Zoom Out Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:next|switch)\b/i],
    targetIds: ['youtube-next'],
    label: 'YouTube Next Video Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:prev|previous)\b/i],
    targetIds: ['youtube-prev'],
    label: 'YouTube Previous Video Button',
  },
  {
    patterns: [/\b(?:yt|youtube)\s*(?:delete|remove|close)\b/i],
    targetIds: ['youtube-delete'],
    label: 'YouTube Delete Button',
  },
  {
    patterns: [/\b(?:vs\s*code|vscode)?\s*copy\s*(?:code)?\b/i],
    targetIds: ['vscode-copy-button'],
    label: 'Copy Code Button',
  },
  {
    patterns: [/\b(?:vs\s*code|vscode)?\s*(?:save|download)\s*(?:file|files|code)?\b/i],
    targetIds: ['vscode-save-button'],
    label: 'Download Files Button',
  },
  {
    patterns: [/\b(?:connect\s*(?:to\s*)?(?:vs\s*code|vscode)|(?:vs\s*code|vscode)\s*(?:open|launch|connect))\b/i],
    targetIds: ['vscode-open-button'],
    label: 'Connect to VS Code Button',
  },
  {
    patterns: [/\b(?:vs\s*code|vscode)\s*(?:file\s*name|filename)\b/i],
    targetIds: ['vscode-filename-input'],
    label: 'VS Code Filename Input',
  },
  {
    patterns: [/\b(?:gmail|send\s+in\s+gmail)\b/i],
    targetIds: ['email-gmail-button'],
    label: 'Send in Gmail Button',
  },
  {
    patterns: [/\b(?:email|mail)\s*(?:send|app|open)\b/i],
    targetIds: ['email-send-button'],
    label: 'Mail App Send Button',
  },
  {
    patterns: [/\b(?:email|mail)\s*copy\b/i],
    targetIds: ['email-copy-button'],
    label: 'Copy Email Button',
  },
  {
    patterns: [/\b(?:email|mail)\s*(?:to|recipient)\b/i],
    targetIds: ['email-to-input'],
    label: 'Email To Input',
  },
  {
    patterns: [/\b(?:email|mail)\s*subject\b/i],
    targetIds: ['email-subject-input'],
    label: 'Email Subject Input',
  },
  {
    patterns: [/\b(?:email|mail)\s*(?:body|message)\b/i],
    targetIds: ['email-body-input'],
    label: 'Email Body Input',
  },
  {
    patterns: [/\bwhatsapp\s*(?:app|open)\b/i],
    targetIds: ['whatsapp-app-button'],
    label: 'Open WhatsApp App Button',
  },
  {
    patterns: [/\bwhatsapp\s*web\b/i],
    targetIds: ['whatsapp-web-button'],
    label: 'Open WhatsApp Web Button',
  },
  {
    patterns: [/\bwhatsapp\s*copy\b/i],
    targetIds: ['whatsapp-copy-button'],
    label: 'WhatsApp Copy Message Button',
  },
  {
    patterns: [/\bwhatsapp\s*(?:phone|number)\b/i],
    targetIds: ['whatsapp-phone-input'],
    label: 'WhatsApp Phone Input',
  },
  {
    patterns: [/\bwhatsapp\s*(?:message|msg|text|chat)\b/i],
    targetIds: ['whatsapp-message-input'],
    label: 'WhatsApp Message Input',
  },
  {
    patterns: [/\b(?:call\s*now|dial|phone\s*call)\b/i],
    targetIds: ['call-dial-button'],
    label: 'Call Now Button',
  },
  {
    patterns: [/\b(?:send\s*sms|sms\s*button)\b/i],
    targetIds: ['call-sms-button'],
    label: 'Send SMS Button',
  },
  {
    patterns: [/\b(?:new\s*tab|open\s*tab)\b/i],
    targetIds: ['website-new-tab-button'],
    label: 'New Tab Button',
  },
  {
    patterns: [/\b(?:google|website|web)\s*(?:tab|external)\b/i],
    targetIds: ['website-open-external', 'website-new-tab-button'],
    label: 'Open Live Google Tab',
  },
  {
    patterns: [/\b(?:google|spotify|website|web|platform)\s*search\s*(?:button|btn)\b/i],
    targetIds: ['website-search-button'],
    label: 'Platform Search Button',
  },
  {
    patterns: [/\b(?:google|spotify|website|web|platform)\s*(?:search\s*(?:bar|box|input|field)|input)\b/i],
    targetIds: ['website-search-input', 'website-address-input'],
    label: 'Platform Search Input',
  },
  {
    patterns: [/\b(?:website|web|browser|spotify)\s*(?:full\s*screen|fullscreen)\b/i],
    targetIds: ['website-fullscreen'],
    label: 'Website Fullscreen Button',
  },
  {
    patterns: [/\b(?:website|web|browser|spotify)\s*(?:small\s*screen|mini\s*screen|pip)\b/i],
    targetIds: ['website-smallscreen'],
    label: 'Website Small Screen Button',
  },
  {
    patterns: [/\b(?:website|spotify|player)\s*(?:next|skip\s*track)\b/i],
    targetIds: ['website-next', 'youtube-next'],
    label: 'Website Next Track Button',
  },
  {
    patterns: [/\b(?:website|spotify|player)\s*(?:prev|previous)\b/i],
    targetIds: ['website-prev', 'youtube-prev'],
    label: 'Website Previous Track Button',
  },
  {
    patterns: [/\b(?:website|spotify)\s*(?:forward|\+2\s*m|2\s*min\s*forward)\b/i],
    targetIds: ['website-seek-forward', 'youtube-seek-forward'],
    label: 'Website Seek Forward (+2m)',
  },
  {
    patterns: [/\b(?:website|spotify)\s*(?:backward|rewind|-2\s*m|2\s*min\s*back)\b/i],
    targetIds: ['website-seek-backward', 'youtube-seek-backward'],
    label: 'Website Seek Backward (-2m)',
  },
  {
    patterns: [/\b(?:allow|grant)\s*(?:&\s*open\s*)?camera\b|\bopen\s*creator\s*camera\b/i],
    targetIds: ['camera-allow-button'],
    label: 'Allow & Open Camera Button',
  },
  {
    patterns: [/\b(?:music|song|sonic)\s*(?:generate|play|create)\b/i],
    targetIds: ['music-generate-button'],
    label: 'Generate Song Button',
  },
  {
    patterns: [/\b(?:music|song|sonic)\s*(?:prompt|lyrics|input|box)\b/i],
    targetIds: ['music-prompt-input'],
    label: 'Song Prompt Input',
  },
  {
    patterns: [/\b(?:live\s*talk|live\s*conversation)\b/i],
    targetIds: ['header-live-talk'],
    label: 'Live Talk Button',
  },
  {
    patterns: [/\b(?:control\s*hub|system\s*control|pc\s*control|volume\s*control|control)\b/i],
    targetIds: ['header-system-control'],
    label: 'Control Hub Button',
  },
  {
    patterns: [/\bcamera\b/i],
    targetIds: ['header-camera'],
    label: 'Camera Button',
  },
  {
    patterns: [/\bformulas?\b/i],
    targetIds: ['header-formulas'],
    label: 'Formulas Button',
  },
  {
    patterns: [/\bplans?\b/i],
    targetIds: ['header-plans'],
    label: 'Plans Button',
  },
  {
    patterns: [/\bsidebar|menu\b/i],
    targetIds: ['header-menu'],
    label: 'Menu / Sidebar Button',
  },
  {
    patterns: [/\b(?:plus|hub|tools)\s*button\b/i],
    targetIds: ['hub-button'],
    label: 'Neural Hub Plus Button',
  },
  {
    patterns: [/\b(?:chat|message)\s*(?:input|box)\b/i],
    targetIds: ['chat-input'],
    label: 'Message Input Box',
  },
  {
    patterns: [/\bsend\s*(?:button|message)?\b/i],
    targetIds: ['chat-send-button'],
    label: 'Send Button',
  },
  {
    patterns: [/\bfull\s*screen|fullscreen\b/i],
    targetIds: ['youtube-fullscreen', 'website-fullscreen'],
    label: 'Fullscreen Button',
  },
  {
    patterns: [/\bsmall\s*screen|mini\s*player|mini\s*screen\b/i],
    targetIds: ['youtube-smallscreen', 'website-smallscreen'],
    label: 'Small Screen Button',
  },
  {
    patterns: [/\bzoom\s*in\b/i],
    targetIds: ['youtube-zoom-in', 'website-zoom-in'],
    label: 'Zoom In Button',
  },
  {
    patterns: [/\bzoom\s*out\b/i],
    targetIds: ['youtube-zoom-out', 'website-zoom-out'],
    label: 'Zoom Out Button',
  },
  {
    patterns: [/\bnext(?:\s*(?:song|track|video))?\b/i],
    targetIds: ['youtube-next', 'website-next'],
    label: 'Next Button',
  },
  {
    patterns: [/\b(?:prev|previous)(?:\s*(?:song|track|video))?\b/i],
    targetIds: ['youtube-prev', 'website-prev'],
    label: 'Previous Button',
  },
  {
    patterns: [/\bpause\b/i],
    targetIds: ['youtube-pause', 'website-pause'],
    label: 'Pause Button',
  },
  {
    patterns: [/\bplay\b/i],
    targetIds: ['youtube-play', 'website-play'],
    label: 'Play Button',
  },
  {
    patterns: [/\bstop\b/i],
    targetIds: ['youtube-stop', 'website-stop'],
    label: 'Stop Button',
  },
  {
    patterns: [/\bsearch\b/i],
    targetIds: ['website-search-button', 'website-search-input'],
    label: 'Search Button',
  },
];

function highlightElement(el: HTMLElement) {
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    const prevOutline = el.style.outline;
    const prevShadow = el.style.boxShadow;
    el.style.outline = '2px solid #22d3ee';
    el.style.boxShadow = '0 0 0 5px rgba(34, 211, 238, 0.45)';
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.boxShadow = prevShadow;
    }, 1400);
  } catch {
    // ignore DOM highlight issues
  }
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function setReactInputValue(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, text);
  } else {
    el.value = text;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

interface SpatialQualifiers {
  hasLeft: boolean;
  hasRight: boolean;
  hasTop: boolean;
  hasBottom: boolean;
  ordinal?: 'first' | 'second' | 'third' | 'last';
}

function extractSpatialQualifiers(query: string): SpatialQualifiers {
  return {
    hasLeft: /\bleft(?:\s*side)?\b/i.test(query),
    hasRight: /\bright(?:\s*side)?\b/i.test(query),
    hasTop: /\b(?:top|upper|header)\b/i.test(query),
    hasBottom: /\b(?:bottom|lower|footer)\b/i.test(query),
    ordinal: /\bfirst\b/i.test(query)
      ? 'first'
      : /\bsecond\b/i.test(query)
      ? 'second'
      : /\bthird\b/i.test(query)
      ? 'third'
      : /\blast\b/i.test(query)
      ? 'last'
      : undefined,
  };
}

function scoreSpatialBonus(el: HTMLElement, sp: SpatialQualifiers): number {
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let bonus = 0;

  if (sp.hasLeft) {
    bonus += cx <= vw * 0.45 ? 8 : -3;
    bonus += Math.max(0, 3 * (1 - cx / vw));
  }
  if (sp.hasRight) {
    bonus += cx >= vw * 0.55 ? 8 : -3;
    bonus += Math.max(0, 3 * (cx / vw));
  }
  if (sp.hasTop) {
    bonus += cy <= vh * 0.35 ? 8 : -3;
  }
  if (sp.hasBottom) {
    bonus += cy >= vh * 0.65 ? 8 : -3;
  }
  return bonus;
}

function findBestDOMTarget(
  query: string,
  preferInputs = false
): { element: HTMLElement; label: string } | null {
  if (typeof document === 'undefined') return null;
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return null;

  const spatial = extractSpatialQualifiers(cleanQuery);
  const hasSpatial = spatial.hasLeft || spatial.hasRight || spatial.hasTop || spatial.hasBottom;

  // 1. Check explicit synonym list unless user purely gave spatial/generic "left button" description without semantic keyword
  for (const syn of TARGET_SYNONYMS) {
    if (syn.patterns.some((p) => p.test(cleanQuery))) {
      for (const tid of syn.targetIds) {
        const matches = Array.from(
          document.querySelectorAll<HTMLElement>(`[data-nexa-target="${tid}"]`)
        ).filter((el) => isElementVisible(el) && !(el as HTMLButtonElement).disabled);
        if (matches.length > 0) {
          if (hasSpatial && matches.length > 1) {
            const ranked = [...matches].sort(
              (a, b) => scoreSpatialBonus(b, spatial) - scoreSpatialBonus(a, spatial)
            );
            return { element: ranked[0], label: syn.label };
          }
          if (spatial.ordinal === 'first') return { element: matches[0], label: syn.label };
          if (spatial.ordinal === 'second' && matches[1]) return { element: matches[1], label: syn.label };
          if (spatial.ordinal === 'third' && matches[2]) return { element: matches[2], label: syn.label };
          return { element: matches[matches.length - 1], label: syn.label };
        }
      }
    }
  }

  // 2. General spatial + fuzzy search across all visible interactive elements on screen
  const selector = preferInputs
    ? 'input:not([type="hidden"]), textarea, [data-nexa-target]'
    : 'button, a, input:not([type="hidden"]), textarea, select, [role="button"], [role="tab"], [data-nexa-target]';

  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => isElementVisible(el) && !(el as HTMLButtonElement).disabled
  );

  const tokens = cleanQuery
    .replace(
      /\b(?:the|button|btn|buttons|click|press|tap|on|in|into|box|field|bar|icon|left|right|top|upper|bottom|lower|side|corner|first|second|third|last|screen)\b/gi,
      ' '
    )
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored: Array<{ el: HTMLElement; score: number; label: string }> = [];

  for (const el of candidates) {
    const targetAttr = (el.getAttribute('data-nexa-target') || '').replace(/-/g, ' ');
    const aria = el.getAttribute('aria-label') || '';
    const title = el.getAttribute('title') || '';
    const placeholder = el.getAttribute('placeholder') || '';
    const text = (el.innerText || el.textContent || '').trim();
    const searchable = `${targetAttr} ${aria} ${title} ${placeholder} ${text}`.toLowerCase();

    let score = 0;
    if (targetAttr && cleanQuery.includes(targetAttr)) score += 12;
    for (const tok of tokens) {
      if (searchable.includes(tok)) {
        score += 4;
      }
    }
    if (preferInputs && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
      score += 3;
    }
    if (hasSpatial) {
      score += scoreSpatialBonus(el, spatial);
    }

    // If pure spatial command ("click left button", "click top right button") and element matches quadrant nicely
    if (score > 0 && (tokens.length === 0 || hasSpatial || score >= 3)) {
      const label = (title || aria || text || placeholder || targetAttr || query).trim().slice(0, 60);
      scored.push({ el, score, label });
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);

  if (spatial.ordinal === 'second' && scored[1]) {
    return { element: scored[1].el, label: scored[1].label };
  }
  if (spatial.ordinal === 'third' && scored[2]) {
    return { element: scored[2].el, label: scored[2].label };
  }
  if (spatial.ordinal === 'last') {
    const pick = scored[Math.min(scored.length - 1, 2)];
    return { element: pick.el, label: pick.label };
  }

  return { element: scored[0].el, label: scored[0].label };
}

export function clickUIElement(query: string): UIActionResult {
  const match = findBestDOMTarget(query, false);
  if (!match) {
    emitSiriHud(false, 'Control not on screen', query);
    return {
      ok: false,
      action: 'click',
      label: query,
      reason: `Could not find an active visible control matching "${query}" on screen right now.`,
    };
  }
  highlightElement(match.element);
  match.element.focus?.();
  match.element.click();
  emitSiriHud(true, `Clicked ${match.label}`);
  return {
    ok: true,
    action: 'click',
    label: match.label,
  };
}

export function typeIntoUIElement(
  targetQuery: string,
  text: string,
  submit = true
): UIActionResult {
  const match = findBestDOMTarget(targetQuery, true);
  if (!match) {
    emitSiriHud(false, 'Input box not found', targetQuery);
    return {
      ok: false,
      action: submit ? 'type_and_submit' : 'type',
      label: targetQuery,
      reason: `Could not find an input box matching "${targetQuery}" on screen right now.`,
    };
  }

  let inputEl: HTMLInputElement | HTMLTextAreaElement | null = null;
  if (match.element instanceof HTMLInputElement || match.element instanceof HTMLTextAreaElement) {
    inputEl = match.element;
  } else {
    const form = match.element.closest('form');
    inputEl = form?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea') || null;
  }

  if (!inputEl) {
    emitSiriHud(false, 'Target is not an input', match.label);
    return {
      ok: false,
      action: submit ? 'type_and_submit' : 'type',
      label: match.label,
      reason: `Matched "${match.label}", which is not a text input.`,
    };
  }

  highlightElement(inputEl);
  inputEl.focus();
  setReactInputValue(inputEl, text);
  emitSiriHud(true, `${submit ? 'Wrote & Submitted' : 'Wrote'} into ${match.label}`, text.slice(0, 40));

  if (submit) {
    const form = inputEl.closest('form');
    setTimeout(() => {
      if (form) {
        const submitBtn = form.querySelector<HTMLButtonElement>(
          'button[type="submit"], [data-nexa-target="website-search-button"], [data-nexa-target="chat-send-button"]'
        );
        if (submitBtn) {
          highlightElement(submitBtn);
          submitBtn.click();
        } else {
          form.requestSubmit?.();
        }
      }
    }, 60);
  }

  return {
    ok: true,
    action: submit ? 'type_and_submit' : 'type',
    label: match.label,
  };
}

export function clearUIElement(targetQuery: string): UIActionResult {
  const match = findBestDOMTarget(targetQuery || 'input', true);
  if (!match) {
    emitSiriHud(false, 'Input box not found', targetQuery);
    return {
      ok: false,
      action: 'clear',
      label: targetQuery,
      reason: `Could not find an editable field matching "${targetQuery}" to clear.`,
    };
  }
  let inputEl: HTMLInputElement | HTMLTextAreaElement | null = null;
  if (match.element instanceof HTMLInputElement || match.element instanceof HTMLTextAreaElement) {
    inputEl = match.element;
  } else {
    const form = match.element.closest('form');
    inputEl = form?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea') || null;
  }
  if (!inputEl) {
    emitSiriHud(false, 'Field is not editable', match.label);
    return {
      ok: false,
      action: 'clear',
      label: match.label,
      reason: `"${match.label}" is not a clearable input field.`,
    };
  }
  highlightElement(inputEl);
  inputEl.focus();
  setReactInputValue(inputEl, '');
  emitSiriHud(true, `Cleared ${match.label}`);
  return {
    ok: true,
    action: 'clear',
    label: match.label,
  };
}
