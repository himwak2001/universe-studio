/**
 * Universe Studio — Markdown Rendering & XSS Sanitization Utility
 */

import { marked } from 'https://cdn.jsdelivr.net/npm/marked@15/+esm';
import DOMPurify from 'https://cdn.jsdelivr.net/npm/dompurify@3/+esm';

marked.setOptions({
  gfm: true,
  breaks: true
});

let hookRegistered = false;

function ensurePurifyHook() {
  if (hookRegistered) return;
  hookRegistered = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

/**
 * Converts Markdown into XSS-sanitized HTML safe for innerHTML insertion.
 * @param {string} markdownText
 * @returns {string}
 */
export function renderMarkdownSafe(markdownText) {
  ensurePurifyHook();
  const rawHtml = marked.parse(String(markdownText ?? ''));
  return DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button'],
    FORBID_ATTR: ['style']
  });
}

/**
 * Counts words in Markdown content accurately enough for writing progress tracking.
 * @param {string} markdownText
 * @returns {number}
 */
export function countWords(markdownText) {
  const cleaned = String(markdownText ?? '')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```/g, ' '))
    .replace(/[#>*_~`|\[\]()-]/g, ' ')
    .trim();

  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}
