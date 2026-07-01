"use strict";

const React = require("react");

const h = React.createElement;

function isInteractiveTarget(target) {
  return Boolean(target && target.closest && target.closest("button, input, select, textarea, a, [role='button']"));
}

function ResponsiveTableContainer({ children, className = "", label = "Scrollable table", stickyFirstColumn = true }) {
  const containerRef = React.useRef(null);
  const dragRef = React.useRef({ active: false, moved: false, x: 0, scrollLeft: 0 });

  function handlePointerDown(event) {
    const node = containerRef.current;
    if (!node || event.button !== 0 || isInteractiveTarget(event.target) || node.scrollWidth <= node.clientWidth) return;
    dragRef.current = {
      active: true,
      moved: false,
      x: event.clientX,
      scrollLeft: node.scrollLeft
    };
    node.setPointerCapture(event.pointerId);
    node.classList.add("is-dragging");
  }

  function handlePointerMove(event) {
    const node = containerRef.current;
    const drag = dragRef.current;
    if (!node || !drag.active) return;
    const deltaX = event.clientX - drag.x;
    if (Math.abs(deltaX) > 4) drag.moved = true;
    if (drag.moved) {
      event.preventDefault();
      node.scrollLeft = drag.scrollLeft - deltaX;
    }
  }

  function finishDrag(event) {
    const node = containerRef.current;
    if (!node || !dragRef.current.active) return;
    if (node.hasPointerCapture && node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
    node.classList.remove("is-dragging");
    window.setTimeout(() => {
      dragRef.current = { active: false, moved: false, x: 0, scrollLeft: 0 };
    }, 0);
  }

  function suppressDraggedClick(event) {
    if (!dragRef.current.moved) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return h("div", {
    ref: containerRef,
    className: ["responsive-table-container", stickyFirstColumn ? "has-sticky-first-column" : "", className].filter(Boolean).join(" "),
    role: "region",
    tabIndex: 0,
    "aria-label": label,
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
    onClickCapture: suppressDraggedClick
  }, children);
}

module.exports = {
  ResponsiveTableContainer
};
