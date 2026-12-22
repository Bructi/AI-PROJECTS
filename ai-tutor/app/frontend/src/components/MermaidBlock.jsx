import { useEffect, useId, useState } from "react";
import mermaid from "mermaid";

let mermaidInitialized = false;

function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "loose",
    theme: "base",
    themeVariables: {
      background: "#fbf8f1",
      primaryColor: "#f3ede0",
      primaryTextColor: "#14211a",
      primaryBorderColor: "#d96b27",
      lineColor: "#3b6b73",
      secondaryColor: "#e8efe9",
      tertiaryColor: "#f7efe3",
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: "13px",
    },
  });
  mermaidInitialized = true;
}

function sanitizeMermaidLatex(src) {
  if (!src) return "";
  return src
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$\n]+?)\$/g, "$1")
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^}]*)\}/g, "$1")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
    .replace(/\\sqrt\{([^}]*)\}/g, "√($1)")
    .replace(/\\approx/g, "≈")
    .replace(/\\(?:rightarrow|to)/g, "→")
    .replace(/\\leftarrow/g, "←")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\leq/g, "≤")
    .replace(/\\geq/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\pm/g, "±")
    .replace(/\\infty/g, "∞");
}

export default function MermaidBlock({ chart }) {
  const rawId = useId().replace(/[:]/g, "");
  const cleaned = sanitizeMermaidLatex((chart || "").trim());
  const [renderState, setRenderState] = useState({ chart: "", svg: "", error: "" });

  useEffect(() => {
    let cancelled = false;
    if (!cleaned) return undefined;

    ensureMermaidInit();
    mermaid
      .render(`mmd_${rawId}_${Date.now()}`, cleaned)
      .then((res) => {
        if (!cancelled) {
          setRenderState({ chart: cleaned, svg: res.svg, error: "" });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderState({
            chart: cleaned,
            svg: "",
            error: err?.message || "Could not render concept diagram.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleaned, rawId]);

  if (!cleaned) return null;

  const activeError = renderState.chart === cleaned ? renderState.error : "";
  const activeSvg = renderState.chart === cleaned ? renderState.svg : "";

  if (activeError) {
    return (
      <div className="my-3 rounded-xl border border-[#e4dccb] bg-[#f5efe2] p-3 text-xs text-[#5c665d]">
        <div className="mb-1 font-semibold text-[#1b241e]">Concept Diagram</div>
        <pre className="overflow-x-auto font-mono text-[11px] text-[#3a463d]">{cleaned}</pre>
      </div>
    );
  }

  return (
    <div className="my-3 overflow-x-auto rounded-xl border border-[#dfd5c2] bg-[#fbf8f1] p-3 shadow-xs">
      <div
        className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
        dangerouslySetInnerHTML={{ __html: activeSvg }}
      />
    </div>
  );
}
