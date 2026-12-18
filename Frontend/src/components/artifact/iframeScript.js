export const iframeScript = `
        <style id="ai-preview-style">
        .ai-selected-element {
            outline: 2px solid #6366f1 !important;
        }
        body.ai-edit-mode .ai-selected-element {
            cursor: move;
        }
        /* Outside edit mode, never show a "draggable" affordance and never
           allow the browser's native HTML5 image/link drag ghost to start. */
        body:not(.ai-edit-mode) * {
            -webkit-user-drag: none;
            user-drag: none;
        }
        </style>
        <script id="ai-preview-script">
        (function () {
            // If this HTML is opened directly (not in an iframe), do nothing.
            if (window === window.parent) {
            return;
            }

            // ---- Sandbox helpers: make generated apps behave inside the preview ----
            // The preview iframe has no allow-modals / allow-forms, so alert() is ignored
            // and href="#" links break page scripts. Handle both here.
            function aiToast(message) {
                var old = document.getElementById('ai-preview-toast');
                if (old) old.remove();
                var t = document.createElement('div');
                t.id = 'ai-preview-toast';
                t.textContent = String(message == null ? '' : message);
                t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:80vw;' +
                    'padding:10px 16px;border-radius:10px;background:#111;color:#fff;font:500 13px/1.4 system-ui,sans-serif;' +
                    'box-shadow:0 8px 30px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;';
                (document.body || document.documentElement).appendChild(t);
                setTimeout(function () { t.remove(); }, 2600);
            }
            window.alert = function (message) { aiToast(message); };
            window.confirm = function () { return true; };
            window.prompt = function (message, def) { return def == null ? null : def; };

            document.addEventListener('click', function (e) {
                var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
                if (!a) return;
                var href = a.getAttribute('href');
                e.preventDefault();
                if (href === '#' || href === '#!') {
                    // Placeholder link: stop the page's own handler, which would call querySelector('#')
                    e.stopImmediatePropagation();
                    return;
                }
                try {
                    var target = document.querySelector(href);
                    if (target) target.scrollIntoView({ behavior: 'smooth' });
                } catch (err) { /* invalid selector: ignore */ }
            }, true);

            document.addEventListener('submit', function (e) {
                e.preventDefault();
            }, true);

            let selectedElement = null;
            let isPotentialDrag = false;
            let isDragging = false;
            let dragStartX = 0;
            let dragStartY = 0;
            let startTranslateX = 0;
            let startTranslateY = 0;
            let editModeEnabled = false;
            const DRAG_THRESHOLD = 4; // px of movement before a click becomes a drag

            // Single source of truth for "is dragging currently allowed".
            // Re-checked on every event rather than cached once, so if edit
            // mode is toggled off mid-gesture the drag stops immediately.
            function isEditModeActive() {
                return editModeEnabled === true && document.body.classList.contains('ai-edit-mode');
            }

            function canDragTarget(target) {
                return (
                    isEditModeActive() &&
                    !!selectedElement &&
                    !!target &&
                    (target === selectedElement || selectedElement.contains(target))
                );
            }

            function getTranslate(el) {
            return {
                x: parseFloat(el.dataset.aiTranslateX || '0'),
                y: parseFloat(el.dataset.aiTranslateY || '0')
            };
            }

            function setTranslate(el, x, y) {
            el.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
            el.dataset.aiTranslateX = String(x);
            el.dataset.aiTranslateY = String(y);
            }

            function buildPayload(el) {
            const computedStyle = window.getComputedStyle(el);
            return {
                tagName: el.tagName,
                className: el.className,
                text: el.innerText,
                styles: {
                padding: computedStyle.padding,
                margin: computedStyle.margin,
                backgroundColor: computedStyle.backgroundColor,
                color: computedStyle.color,
                fontSize: computedStyle.fontSize
                }
            };
            }

            function clearSelected() {
            if (selectedElement) {
                selectedElement.classList.remove('ai-selected-element');
                selectedElement.removeAttribute('data-ai-selected');
                selectedElement.style.outline = '';
                selectedElement = null;
            }
            }

            function selectElement(target) {
            clearSelected();

            // Don't select body or html
            if (!target || target.tagName === 'BODY' || target.tagName === 'HTML') {
                window.parent.postMessage({ type: 'CLEAR_SELECTION' }, '*');
                return;
            }

            selectedElement = target;
            selectedElement.classList.add('ai-selected-element');
            selectedElement.setAttribute('data-ai-selected', 'true');

            window.parent.postMessage({
                type: 'ELEMENT_SELECTED',
                payload: buildPayload(selectedElement)
            }, '*');
            }

            function deleteSelected() {
            if (!selectedElement) return;
            selectedElement.remove();
            selectedElement = null;
            window.parent.postMessage({ type: 'CLEAR_SELECTION' }, '*');
            }

            // Returns the page html without anything the editor added
            // (selection outline, edit-mode classes, injected style + script).
            function getCleanHtml() {
                const clone = document.documentElement.cloneNode(true);
                clone.querySelectorAll('.ai-selected-element,[data-ai-selected]').forEach(function (el) {
                    el.classList.remove('ai-selected-element');
                    el.removeAttribute('data-ai-selected');
                    el.style.outline = '';
                    if (!el.getAttribute('class')) el.removeAttribute('class');
                    if (!el.getAttribute('style')) el.removeAttribute('style');
                });
                const body = clone.querySelector('body');
                if (body) {
                    body.classList.remove('ai-edit-mode', 'ai-dragging');
                    if (!body.getAttribute('class')) body.removeAttribute('class');
                }
                const style = clone.querySelector('#ai-preview-style');
                if (style) style.remove();
                const script = clone.querySelector('#ai-preview-script');
                if (script) script.remove();
                return '<!DOCTYPE html>\\n' + clone.outerHTML;
            }

            function cancelDragState() {
                isPotentialDrag = false;
                isDragging = false;
                document.body.classList.remove('ai-dragging');
            }

            // Always block default navigation/submission — selection itself
            // happens on mouseup below, once we know it wasn't a drag.
            // (Changed from the Website Builder: only block clicks while editing,
            // so the artifact's own buttons / menus still work in the normal preview.)
            document.addEventListener('click', function (e) {
            if (!isEditModeActive()) return;
            e.preventDefault();
            e.stopPropagation();
            }, true);

            // Kill native HTML5 drag (images, links, etc.) unless we're
            // explicitly edit-dragging the currently selected element.
            // This is the piece that a pure mousedown/mousemove system
            // can't catch on its own — the browser takes over the gesture
            // the instant "dragstart" fires on a draggable element.
            document.addEventListener('dragstart', function (e) {
                if (!canDragTarget(e.target)) {
                    e.preventDefault();
                }
            }, true);

            document.addEventListener('mousedown', function (e) {
            const target = e.target;
            if (!target || target.tagName === 'BODY' || target.tagName === 'HTML') {
                isPotentialDrag = false;
                return;
            }

            dragStartX = e.clientX;
            dragStartY = e.clientY;
            isDragging = false;

            // Only an already-selected element can be picked up and dragged,
            // and only while edit mode is enabled. Re-verified via
            // canDragTarget() rather than trusting a cached flag.
            if (canDragTarget(target)) {
                isPotentialDrag = true;
                const translate = getTranslate(selectedElement);
                startTranslateX = translate.x;
                startTranslateY = translate.y;
            } else {
                isPotentialDrag = false;
            }
            });

            document.addEventListener('mousemove', function (e) {
            if (!isPotentialDrag || !selectedElement) return;

            // Re-check on every move: if edit mode was switched off (or
            // selection cleared) mid-gesture, stop dragging immediately
            // instead of finishing the movement that was already in flight.
            if (!canDragTarget(selectedElement)) {
                cancelDragState();
                return;
            }

            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;

            if (!isDragging && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
                isDragging = true;
                document.body.classList.add('ai-dragging');
            }

            if (isDragging) {
                setTranslate(selectedElement, startTranslateX + dx, startTranslateY + dy);
            }
            });

            document.addEventListener('mouseup', function (e) {
            const wasDragging = isDragging;

            if (wasDragging && selectedElement && canDragTarget(selectedElement)) {
                document.body.classList.remove('ai-dragging');

                // Let the parent panel know the box/position may have changed.
                window.parent.postMessage({
                type: 'ELEMENT_SELECTED',
                payload: buildPayload(selectedElement)
                }, '*');
            } else if (wasDragging) {
                // Edit mode was disabled mid-drag — don't report a position
                // change that shouldn't have been allowed to happen.
                document.body.classList.remove('ai-dragging');
            }

            isPotentialDrag = false;
            isDragging = false;

            // No drag happened — this was a plain click. Only select
            // something when edit mode is on; outside edit mode the page
            // behaves like a normal preview with no highlighting at all.
            if (!wasDragging && isEditModeActive()) {
                selectElement(e.target);
            }
            });

            document.addEventListener('keydown', function (e) {
            if (!selectedElement || !isEditModeActive()) return;

            const active = document.activeElement;
            const isEditableFocus =
                active &&
                (active.tagName === 'INPUT' ||
                active.tagName === 'TEXTAREA' ||
                active.isContentEditable);

            // Don't hijack Delete/Backspace while the user is typing somewhere.
            if (isEditableFocus) return;

            if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                deleteSelected();
            }
            });

            window.addEventListener('message', function (event) {
            if (event.data.type === 'UPDATE_ELEMENT' && selectedElement && isEditModeActive()) {
                const updates = event.data.payload;

                if (updates.className !== undefined) {
                    selectedElement.className = updates.className;

                    // Keep the selection class while editing
                    selectedElement.classList.add("ai-selected-element");
                    selectedElement.setAttribute("data-ai-selected", "true");
                }

                if (updates.text !== undefined) {
                selectedElement.innerText = updates.text;
                }

                if (updates.styles) {
                Object.assign(selectedElement.style, updates.styles);
                }
            } else if (event.data.type === 'SET_EDIT_MODE') {
                editModeEnabled = event.data.payload === true;
                document.body.classList.toggle('ai-edit-mode', editModeEnabled);

                // Turning edit mode off should leave nothing selected/highlighted,
                // and it should also cancel any drag in progress and tell the
                // parent to hide the edit panel.
                if (!editModeEnabled) {
                    cancelDragState();
                    if (selectedElement) {
                        clearSelected();
                        window.parent.postMessage({ type: 'CLEAR_SELECTION' }, '*');
                    }
                }
            } else if (event.data.type === 'DELETE_ELEMENT') {
                // Lets an external delete button (e.g. in EditedPanel) remove
                // the currently selected element without needing focus inside the iframe.
                if (isEditModeActive()) {
                    deleteSelected();
                }
            } else if (event.data.type === 'GET_HTML') {
                window.parent.postMessage({
                    type: 'HTML_RESULT',
                    requestId: event.data.requestId,
                    html: getCleanHtml()
                }, '*');
            } else if (event.data.type === 'CLEAR_SELECTION_REQUEST') {
                cancelDragState();
                clearSelected();

                // extra safety: remove our class + outline from any stray elements
                document.querySelectorAll('.ai-selected-element,[data-ai-selected]').forEach(function (el) {
                el.classList.remove('ai-selected-element');
                el.removeAttribute('data-ai-selected');
                el.style.outline = '';
                });
            }
            });
        })();
        </script>
`;