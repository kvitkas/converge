import { codeToHtml } from "shiki";
import { CopyButton } from "@/components/copy-button";

export async function CodeBlock({
  code,
  language,
  filename
}: {
  code: string;
  language: "javascript" | "diff" | "text";
  filename: string;
}) {
  const html = await codeToHtml(code, { lang: language, theme: "github-dark-default" });
  return (
    <div className="code-frame">
      <div className="code-toolbar">
        <span>{filename}</span>
        <CopyButton value={code} />
      </div>
      <div className="highlighted-code" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
