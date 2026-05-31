"use strict";

const React = require("react");

const h = React.createElement;

const ICON_PATHS = {
  clipboard: "M9 3h6l1 2h3v16H5V5h3l1-2Zm0 6h6M9 13h6M9 17h4",
  folder: "M3 7h7l2 2h9v10H3V7Zm0 4h18",
  box: "M4 8l8-4 8 4-8 4-8-4Zm0 0v8l8 4 8-4V8M12 12v8",
  megaphone: "M4 13h3l10 4V5L7 9H4v4Zm3 0 2 6h3",
  chart: "M5 19V9m7 10V5m7 14v-8",
  wallet: "M4 7h15v12H4V7Zm12 4h4v4h-4",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3Zm-3 9 2 2 4-5",
  gear: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v3m0 12v3M4.2 5.8l2.1 2.1m11.4 8.2 2.1 2.1M3 12h3m12 0h3M4.2 18.2l2.1-2.1m11.4-8.2 2.1-2.1",
  people: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-4 2-6 5-6s5 2 5 6M12 20c.4-3 2-5 5-5 2.5 0 4 2 4 5",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6M9 12h6M9 16h4",
  discount: "M7 7h.01M17 17h.01M6 18 18 6M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  alert: "M12 3 2 21h20L12 3Zm0 6v5m0 3h.01"
};

function Icon({ name }) {
  const path = ICON_PATHS[name] || ICON_PATHS.chart;
  return h("svg", {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, h("path", { d: path }));
}

function cardClass(base, tone, extraClass) {
  return [base, "gradient-card", tone ? `tone-${tone}` : "", extraClass || ""].filter(Boolean).join(" ");
}

function GlassCard({ children, className }) {
  return h("section", { className: ["glass-card", className || ""].filter(Boolean).join(" ") }, children);
}

function GradientCard({ children, tone, className, onClick, as = "div" }) {
  return h(as, {
    type: as === "button" ? "button" : undefined,
    className: cardClass("gradient-card-shell", tone, className),
    onClick
  }, children);
}

function FloatingIconCard({ label, title, description, icon, tone, onClick, className }) {
  return h(GradientCard, { as: onClick ? "button" : "div", tone, className: ["floating-icon-card", className || ""].filter(Boolean).join(" "), onClick },
    h("div", { className: "card-kicker-row" },
      h("span", { className: "card-kicker" }, label || "Module"),
      h("span", { className: "card-indicator" }, tone || "Live")
    ),
    h("div", { className: "floating-card-title" }, title),
    description ? h("div", { className: "floating-card-description" }, description) : null,
    h("div", { className: "floating-icon-wrap" }, h(Icon, { name: icon }))
  );
}

function StatsCard({ label, value, subtext, icon, tone, onClick, className }) {
  const renderedValue = value === null || value === undefined || value === "" ? "0" : String(value);
  return h(GradientCard, { as: onClick ? "button" : "div", tone, className: ["stats-card", className || ""].filter(Boolean).join(" "), onClick },
    h("div", { className: "card-kicker-row" },
      h("span", { className: "card-kicker" }, "Quick Stats"),
      h("span", { className: "card-indicator" }, "Live")
    ),
    h("div", { className: "stats-card-value" }, renderedValue),
    h("div", { className: "stats-card-label" }, label),
    subtext ? h("div", { className: "stats-card-subtext" }, subtext) : null,
    h("div", { className: "floating-icon-wrap" }, h(Icon, { name: icon }))
  );
}

function AssemblyLoader({ panels = 6, className }) {
  return h("section", { className: ["assembly-loader", className || ""].filter(Boolean).join(" "), "aria-busy": "true" },
    Array.from({ length: panels }).map((_, index) => h("div", {
      key: index,
      className: "assembly-piece",
      style: { animationDelay: `${index * 80}ms` }
    }))
  );
}

module.exports = {
  AssemblyLoader,
  FloatingIconCard,
  GlassCard,
  GradientCard,
  Icon,
  StatsCard
};
