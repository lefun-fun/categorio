import classNames from "classnames";
import { ReactNode, useId, useState } from "react";

export default function TextBox({
  caption,
  text,
  readOnly = false,
  strikeThrough = false,
  faded = false,
  onChange,
  maxLength,
  end,
  children,
}: {
  // Inside the empty input, and on top of the box otherwise.
  caption: ReactNode;
  text: string;
  // Only shows the text, wrapped instead of cut, with the caption on top.
  readOnly?: boolean;
  // For a read-only box.
  strikeThrough?: boolean;
  faded?: boolean;
  end?: ReactNode;
  // For an input.
  onChange?: (text: string) => void;
  maxLength?: number;
  children?: ReactNode;
}): ReactNode {
  const [focused, setFocused] = useState(false);
  const inputId = useId();

  const captionOnTop = readOnly || focused || text;

  const boxClassName =
    "w-full pb-1.5 pt-2 border border-neutral-400 rounded-xs";
  const textClassName = "text-neutral-800 font-medium text-lg";

  return (
    <div className={classNames("relative", faded && "opacity-50")}>
      <label
        htmlFor={readOnly ? undefined : inputId}
        className={classNames(
          "absolute truncate",
          captionOnTop
            ? "-top-2 left-2 max-w-[calc(100%-1rem)] bg-board text-xs px-0.5"
            : // Where the input's text goes, a little below the middle.
              "top-1/2 -translate-y-1/2 mt-px inset-x-px px-3.5 font-light",
          focused ? "text-primary" : "text-neutral-700",
        )}
      >
        {caption}
      </label>
      {readOnly ? (
        // Slightly tighter lines than the input's, when the text wraps, but as high
        // on one line.
        <div
          className={classNames(
            boxClassName,
            "pl-3.5",
            end === undefined ? "pr-3.5" : "pr-2",
            "min-h-[2.75rem] flex items-center gap-2",
          )}
        >
          <div
            className={classNames(
              textClassName,
              "leading-snug flex-1 min-w-0 wrap-anywhere",
              strikeThrough && "line-through",
            )}
          >
            {text}
          </div>
          {end}
        </div>
      ) : (
        <input
          id={inputId}
          type="text"
          maxLength={maxLength}
          className={classNames(
            boxClassName,
            textClassName,
            "px-3.5",
            "focus:caret-primary focus:outline-2 focus:outline-primary",
          )}
          value={text}
          onChange={(e) => onChange?.(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        ></input>
      )}
      {children}
    </div>
  );
}
