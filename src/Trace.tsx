import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  FilePen,
  FileText,
  Globe,
  LoaderCircle,
  Search,
  Sparkles,
  Ticket,
} from "lucide-react";
import type { Step } from "./model";

const glyphs = {
  thought: Sparkles,
  search: Search,
  read: FileText,
  edit: FilePen,
  browser: Globe,
  ticket: Ticket,
};

export function Trace({
  steps,
  animate = false,
  children,
}: {
  steps: Step[];
  animate?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const [count, setCount] = useState(animate ? 1 : steps.length);
  useEffect(() => {
    if (!animate || count >= steps.length) return;
    const timer = setTimeout(() => setCount((value) => value + 1), 420);
    return () => clearTimeout(timer);
  }, [animate, count, steps.length]);
  const visible = steps.slice(0, count);
  const busy = count < steps.length;
  return (
    <div>
      <div className="trace">
        <button
          type="button"
          className="trace-head"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
          <span>{busy ? "Optima is working" : `${steps.length} steps`}</span>
          <ChevronDown className={open ? "open" : ""} />
        </button>
        {open &&
          visible.map((step, index) => {
            const Icon = glyphs[step.kind];
            const current = busy && index === visible.length - 1;
            return (
              <div
                className={"step kind-" + step.kind}
                key={step.title + index}
              >
                <i>
                  {current ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Icon />
                  )}
                </i>
                <div>
                  <b>{step.title}</b>
                  <small>{step.detail}</small>
                </div>
                {current ? (
                  <LoaderCircle className="animate-spin muted" />
                ) : (
                  <Check className="ok" />
                )}
              </div>
            );
          })}
      </div>
      {(!animate || !busy) && children}
    </div>
  );
}
