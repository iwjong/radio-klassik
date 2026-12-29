import { useCallback, useMemo, useState } from "react";
import {
  MUSIC_QUOTES,
  formatMusicQuote,
  pickRandomMusicQuote,
  type MusicQuote,
} from "../lib/musicQuotes";

export function QuoteGeneratorPage() {
  const [current, setCurrent] = useState<MusicQuote>(() => pickRandomMusicQuote());
  const [copied, setCopied] = useState<string | null>(null);

  const formatted = useMemo(() => formatMusicQuote(current), [current]);

  const shuffle = useCallback(() => {
    setCurrent(pickRandomMusicQuote());
  }, []);

  const copy = useCallback(async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied("error");
    }
  }, []);

  const tsExport = useMemo(() => {
    const lines = MUSIC_QUOTES.map(
      (q) =>
        `  { text: ${JSON.stringify(q.text)}, author: ${JSON.stringify(q.author)} },`,
    );
    return `export const MUSIC_QUOTES = [\n${lines.join("\n")}\n] as const;\n`;
  }, []);

  const homeHref = import.meta.env.BASE_URL;

  return (
    <div className="stage">
      <main className="screen page">
        <header className="page-head">
          <h1>Music quotes</h1>
          <span className="num">{MUSIC_QUOTES.length}</span>
        </header>

        <div className="stack">
          <figure className="quote">
            <blockquote className="now">“{current.text}”</blockquote>
            <figcaption>{current.author}</figcaption>
          </figure>

          <div className="actions">
            <button type="button" className="btn" onClick={shuffle}>
              Next quote
            </button>
            <button type="button" className="btn" onClick={() => void copy("quote", formatted)}>
              Copy quote
            </button>
            <button type="button" className="btn" onClick={() => void copy("array", tsExport)}>
              Copy all as TypeScript
            </button>
          </div>

          <p role="status">
            {copied === "error"
              ? "The clipboard is not available here."
              : copied
                ? `Copied the ${copied}.`
                : ""}
          </p>

          <p>
            <a href={homeHref}>Back to Radio Klassik</a>
          </p>
        </div>
      </main>
    </div>
  );
}
