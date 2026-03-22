// ==UserScript==
// @name         Claude.ai Screen Reader Support (NVDA/JAWS)
// @namespace    http://tampermonkey.net/
// @version      1.7
// @description  Makes Claude.ai usable with screen readers. Blocks Anthropic's broken aria-live streaming spam, announces completed responses, adds heading navigation (h2/h3) for message turns.
// @author       Anouk
// @match        https://claude.ai/*
// @grant        none
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/560229/Claudeai%20Screen%20Reader%20Support%20%28NVDAJAWS%29.user.js
// @updateURL https://update.greasyfork.org/scripts/560229/Claudeai%20Screen%20Reader%20Support%20%28NVDAJAWS%29.meta.js
// ==/UserScript==

// What this script does:
//
// 1. BLOCKS STREAMING SPAM: Anthropic adds aria-live="polite" to response
//    containers during streaming, causing NVDA/JAWS to repeatedly read
//    partial text as it arrives. This script intercepts and disables these
//    aria-live regions in real-time.
//
// 2. ANNOUNCES COMPLETED RESPONSES: When a response finishes streaming,
//    the full text is announced once via our own aria-live region.
//
// 3. HEADING NAVIGATION: Adds hidden h2 headings for user messages and
//    h3 headings for Claude responses, so you can jump between turns
//    using the H key in browse mode.
//
// Tested with: NVDA + Chrome, March 2026

(function() {
    'use strict';

    // === CONFIGURATION ===

    const HEADING_PREVIEW_LENGTH = 50;
    const ANNOUNCE_DELAY = 500;
    const POLL_INTERVAL = 2000;
    const DEBOUNCE_MS = 500;
    const OUR_ID = 'claude-a11y-live-region';

    // === REAL-TIME ARIA-LIVE INTERCEPTOR ===

    const ariaInterceptor = new MutationObserver((mutations) => {
        mutations.forEach(mutation => {
            if (mutation.type === 'attributes' && mutation.attributeName === 'aria-live') {
                const el = mutation.target;
                if (el.id === OUR_ID) return;
                const val = el.getAttribute('aria-live');
                if (val && val !== 'off') {
                    el.setAttribute('aria-live', 'off');
                }
            }

            if (mutation.type === 'attributes' && mutation.attributeName === 'role') {
                const el = mutation.target;
                if (el.id === OUR_ID) return;
                if (el.getAttribute('role') === 'status') {
                    el.removeAttribute('role');
                }
            }

            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType !== 1) return;

                    if (node.getAttribute && node.id !== OUR_ID) {
                        if (node.getAttribute('aria-live') && node.getAttribute('aria-live') !== 'off') {
                            node.setAttribute('aria-live', 'off');
                        }
                        if (node.getAttribute('role') === 'status') {
                            node.removeAttribute('role');
                        }
                    }

                    if (node.querySelectorAll) {
                        node.querySelectorAll('[aria-live]:not(#' + OUR_ID + ')').forEach(child => {
                            if (child.getAttribute('aria-live') !== 'off') {
                                child.setAttribute('aria-live', 'off');
                            }
                        });
                        node.querySelectorAll('[role="status"]:not(#' + OUR_ID + ')').forEach(child => {
                            child.removeAttribute('role');
                        });
                    }
                });
            }
        });
    });

    ariaInterceptor.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-live', 'role']
    });

    document.querySelectorAll('[aria-live]:not(#' + OUR_ID + ')').forEach(el => {
        el.setAttribute('aria-live', 'off');
    });

    // === OUR ARIA-LIVE REGION ===

    const liveRegion = document.createElement('div');
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('aria-atomic', 'true');
    liveRegion.setAttribute('role', 'status');
    liveRegion.id = OUR_ID;
    liveRegion.style.cssText = `
        position: absolute;
        left: -10000px;
        width: 1px;
        height: 1px;
        overflow: hidden;
    `;
    document.body.appendChild(liveRegion);

    const announcedElements = new WeakSet();

    function announce(text) {
        liveRegion.textContent = '';
        setTimeout(() => {
            liveRegion.textContent = text;
        }, 100);
    }

    // === DEBOUNCE UTILITY ===

    function debounce(fn, ms) {
        let timer = null;
        return function() {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                timer = null;
                fn();
            }, ms);
        };
    }

    // === HEADING NAVIGATION ===

    const HEADING_MARKER = 'data-a11y-has-heading';

    function addHeadings() {
        const userMessages = document.querySelectorAll('[data-testid="user-message"]');
        let questionCount = 0;

        userMessages.forEach((message) => {
            questionCount++;
            if (message.getAttribute(HEADING_MARKER)) return;
            message.setAttribute(HEADING_MARKER, 'true');

            const text = message.innerText?.trim() || '';
            const headingText = text.substring(0, HEADING_PREVIEW_LENGTH) + (text.length > HEADING_PREVIEW_LENGTH ? '...' : '');

            const heading = document.createElement('h2');
            heading.textContent = `Question ${questionCount}: ${headingText}`;
            heading.className = 'claude-a11y-heading';
            heading.style.cssText = `
                position: absolute;
                left: -10000px;
                width: 1px;
                height: 1px;
                overflow: hidden;
            `;

            if (message.parentElement && !message.parentElement.querySelector('h2.claude-a11y-heading')) {
                message.parentElement.insertBefore(heading, message);
            }
        });

        const responses = document.querySelectorAll('[data-is-streaming="false"]');
        let answerCount = 0;

        responses.forEach((response) => {
            answerCount++;
            if (response.getAttribute(HEADING_MARKER)) return;
            response.setAttribute(HEADING_MARKER, 'true');

            const text = response.innerText?.trim() || '';
            const headingText = text.substring(0, HEADING_PREVIEW_LENGTH) + (text.length > HEADING_PREVIEW_LENGTH ? '...' : '');

            const heading = document.createElement('h3');
            heading.textContent = `Answer ${answerCount}: ${headingText}`;
            heading.className = 'claude-a11y-heading';
            heading.style.cssText = `
                position: absolute;
                left: -10000px;
                width: 1px;
                height: 1px;
                overflow: hidden;
            `;

            if (response.parentElement && !response.parentElement.querySelector('h3.claude-a11y-heading')) {
                response.parentElement.insertBefore(heading, response);
            }
        });
    }

    // === RESPONSE ANNOUNCEMENTS ===

    function checkForNewResponses() {
        const responses = document.querySelectorAll('[data-is-streaming="false"]');

        responses.forEach(response => {
            if (announcedElements.has(response)) return;

            const responseText = response.innerText?.trim();
            if (!responseText) return;

            announcedElements.add(response);
            announce(responseText);
        });
    }

    // === DEBOUNCED VERSIONS ===

    const debouncedCheckResponses = debounce(checkForNewResponses, DEBOUNCE_MS);
    const debouncedAddHeadings = debounce(addHeadings, DEBOUNCE_MS);

    // === STREAMING STATE OBSERVER ===

    const streamingObserver = new MutationObserver((mutations) => {
        let streamingJustStopped = false;

        mutations.forEach(mutation => {
            if (mutation.type === 'attributes' && mutation.attributeName === 'data-is-streaming') {
                if (mutation.target.getAttribute('data-is-streaming') === 'false') {
                    streamingJustStopped = true;
                }
            }
        });

        if (streamingJustStopped) {
            setTimeout(() => {
                debouncedCheckResponses();
                debouncedAddHeadings();
            }, ANNOUNCE_DELAY);
        }
    });

    streamingObserver.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-is-streaming']
    });

    // === PERIODIC POLL ===

    setInterval(() => {
        const unmarkedUser = document.querySelector('[data-testid="user-message"]:not([' + HEADING_MARKER + '])');
        const unmarkedResponse = document.querySelector('[data-is-streaming="false"]:not([' + HEADING_MARKER + '])');

        if (unmarkedUser || unmarkedResponse) {
            debouncedAddHeadings();
        }
    }, POLL_INTERVAL);

    // === INITIAL RUN ===

    setTimeout(() => {
        document.querySelectorAll('[aria-live]:not(#' + OUR_ID + ')').forEach(el => {
            el.setAttribute('aria-live', 'off');
        });

        const existingResponses = document.querySelectorAll('[data-is-streaming="false"]');
        existingResponses.forEach(response => {
            announcedElements.add(response);
        });

        addHeadings();
    }, 1000);

    console.log('Claude Screen Reader Support v1.7 loaded');
})();
