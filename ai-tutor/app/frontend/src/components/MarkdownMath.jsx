import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import MermaidBlock from "./MermaidBlock";
import { normalizeMathText } from "../utils/normalizeMath";

export default function MarkdownMath({ content, className = "" }) {
  const normalized = normalizeMathText(content);

  return (
    <div className={`tutor-prose ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[rehypeRaw, [rehypeKatex, { strict: false, throwOnError: false }]]}
        components={{
          table({ children, ...props }) {
            return (
              <div className="my-3.5 overflow-x-auto rounded-xl border border-[#d5c8b2] bg-[#fbf8f1] shadow-2xs">
                <table {...props}>{children}</table>
              </div>
            );
          },
          code({ className: codeClass, children, ...props }) {
            const match = /language-(\w+)/.exec(codeClass || "");
            const lang = match ? match[1].toLowerCase() : "";
            const codeText = String(children).replace(/\n$/, "");

            if (lang === "mermaid") {
              return <MermaidBlock chart={codeText} />;
            }

            if (match) {
              return (
                <pre>
                  <code className={codeClass} {...props}>
                    {codeText}
                  </code>
                </pre>
              );
            }

            return (
              <code className={codeClass} {...props}>
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          a({ href, children, ...props }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#3b6b73] underline decoration-[#3b6b73]/40 underline-offset-2 hover:text-[#d96b27]"
                {...props}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
