"use client";

import { useEffect, useRef, useState } from 'react';
import katex from 'katex';

interface ProtectedExamTextProps {
  content: string;
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  fontWeight?: string;
  className?: string;
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function hasKatexMath(text: string): boolean {
  return /(\$\$[\s\S]*?\$\$|\$[^\$]+?\$)/.test(text);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }

    const words = paragraph.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          // Break exceptionally long words character by character
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        }
      }
    }

    if (currentLine) lines.push(currentLine);
  }

  return lines.length ? lines : [''];
}

function ClosedShadowMathContent({
  content,
  color,
  fontSize,
}: {
  content: string;
  color: string;
  fontSize: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<ShadowRoot | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!shadowRef.current) {
      shadowRef.current = host.attachShadow({ mode: 'closed' });
    }
    const shadow = shadowRef.current;
    shadow.innerHTML = '';

    // Copy active document stylesheets so KaTeX formulas render properly inside closed Shadow DOM
    document.querySelectorAll('link[rel="stylesheet"]').forEach((linkEl) => {
      const href = linkEl.getAttribute('href');
      if (href) {
        const clone = document.createElement('link');
        clone.rel = 'stylesheet';
        clone.href = href;
        shadow.appendChild(clone);
      }
    });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
        user-select: none;
        -webkit-user-select: none;
        pointer-events: none;
      }
      .wrap {
        color: ${color};
        font-size: ${fontSize}px;
        line-height: 1.65;
        word-break: break-word;
      }
      .katex-block {
        display: block;
        margin: 8px 0;
        text-align: center;
      }
      .katex-inline {
        display: inline-block;
        padding: 0 3px;
      }
      .arabic {
        direction: rtl;
        font-family: serif;
        font-size: ${Math.round(fontSize * 1.15)}px;
        line-height: 1.9;
      }
    `;
    shadow.appendChild(style);

    const wrapper = document.createElement('div');
    wrapper.className = `wrap${containsArabic(content) ? ' arabic' : ''}`;

    const regex = /(\$\$[\s\S]*?\$\$|\$[^\$]+?\$)/g;
    const parts = content.split(regex);
    for (const part of parts) {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const span = document.createElement('span');
        span.className = 'katex-block';
        span.innerHTML = katex.renderToString(part.slice(2, -2), {
          displayMode: true,
          throwOnError: false,
        });
        wrapper.appendChild(span);
      } else if (part.startsWith('$') && part.endsWith('$')) {
        const span = document.createElement('span');
        span.className = 'katex-inline';
        span.innerHTML = katex.renderToString(part.slice(1, -1), {
          displayMode: false,
          throwOnError: false,
        });
        wrapper.appendChild(span);
      } else if (part) {
        const span = document.createElement('span');
        if (containsArabic(part)) span.className = 'arabic';
        span.textContent = part;
        wrapper.appendChild(span);
      }
    }

    shadow.appendChild(wrapper);
  }, [content, color, fontSize]);

  return <div ref={hostRef} className="w-full select-none pointer-events-none" />;
}

export default function ProtectedExamText({
  content,
  fontSize = 16,
  lineHeight = 26,
  color = '#f1f5f9',
  fontWeight = '500',
  className = '',
}: ProtectedExamTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const isMath = hasKatexMath(content);

  useEffect(() => {
    if (isMath) return;
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = Math.floor(el.getBoundingClientRect().width);
      if (nextWidth > 0) setContainerWidth(nextWidth);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMath]);

  useEffect(() => {
    if (isMath || containerWidth <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isRtl = containsArabic(content);
    const effectiveFontSize = isRtl ? Math.round(fontSize * 1.18) : fontSize;
    const effectiveLineHeight = isRtl ? Math.round(lineHeight * 1.25) : lineHeight;
    const fontFamily = isRtl
      ? 'serif'
      : 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const fontSpec = `${fontWeight} ${effectiveFontSize}px ${fontFamily}`;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      ctx.font = fontSpec;
      const paddingY = 4;
      const lines = wrapTextLines(ctx, content, Math.max(120, containerWidth - 4));
      const cssHeight = Math.max(effectiveLineHeight + paddingY * 2, lines.length * effectiveLineHeight + paddingY * 2);

      canvas.width = Math.ceil(containerWidth * dpr);
      canvas.height = Math.ceil(cssHeight * dpr);
      canvas.style.width = `${containerWidth}px`;
      canvas.style.height = `${cssHeight}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, containerWidth, cssHeight);
      ctx.font = fontSpec;
      ctx.fillStyle = color;
      ctx.textBaseline = 'top';

      if (isRtl) {
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
      } else {
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
      }

      lines.forEach((line, idx) => {
        const y = paddingY + idx * effectiveLineHeight;
        const x = isRtl ? containerWidth - 2 : 0;
        ctx.fillText(line, x, y);
      });
    };

    draw();
    if (document.fonts?.ready) {
      void document.fonts.ready.then(draw);
    }
  }, [content, containerWidth, fontSize, lineHeight, color, fontWeight, isMath]);

  if (!content) return null;

  if (isMath) {
    return (
      <div className={className}>
        <ClosedShadowMathContent content={content} color={color} fontSize={fontSize} />
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`w-full select-none pointer-events-none ${className}`}>
      <canvas ref={canvasRef} className="block max-w-full" />
    </div>
  );
}
