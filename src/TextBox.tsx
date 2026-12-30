import classNames from "classnames";
import { ReactNode, useId, useState } from "react";

export default function TextBox({
  caption,
  text,
  readOnly = false,
  strikeThrough,
  faded = false,
  emphasis = false,
  onChange,
  maxLength,
  captionNote,
  end,
  children,
}: {
  // Inside the empty input, and on top of the box otherwise.
  caption: ReactNode;
  text: string;
  // Only shows the text, wrapped instead of cut, with the caption on top.
  readOnly?: boolean;
  strikeThrough: boolean;
  faded?: boolean;
  emphasis?: boolean;
  onChange?: (text: string) => void;
  maxLength?: number;
  // Shown after the caption, when it is on top.
  captionNote?: ReactNode;
  // Shown at the end of the input.
  end?: ReactNode;
  children?: ReactNode;
}): ReactNode {
  const [focused, setFocused] = useState(false);
  const inputId = useId();

  const captionOnTop = readOnly || focused || text;

  const boxClassName = classNames(
    "px-3.5 w-full",
    end !== undefined && "pr-12",
    "pb-1.5 pt-2",
    "border border-neutral-400 rounded-xs",
    "text-neutral-800 font-medium text-lg",
    strikeThrough && "line-through",
  );

  return (
    <div className={classNames("relative", faded && "opacity-50")}>
      <label
        htmlFor={readOnly ? undefined : inputId}
        className={classNames(
          "absolute truncate",
          captionOnTop
            ? "-top-2 left-2 max-w-[calc(100%-1rem)] bg-white text-xs px-0.5"
            : // Where the input's text goes, a little below the middle.
              "top-1/2 -translate-y-1/2 mt-px inset-x-px px-3.5 font-light",
          focused ? "text-primary" : "text-neutral-700",
          emphasis && "font-medium",
        )}
      >
        {caption}
        {captionOnTop && captionNote && (
          <span className="font-normal text-neutral-500">
            {" · "}
            {captionNote}
          </span>
        )}
      </label>
      {readOnly ? (
        // Slightly tighter lines than the input's, when the text wraps, but as high
        // on one line.
        <div
          className={classNames(
            boxClassName,
            "wrap-anywhere leading-snug min-h-[2.75rem] flex items-center",
          )}
        >
          {text}
        </div>
      ) : (
        <input
          id={inputId}
          type="text"
          maxLength={maxLength}
          className={classNames(
            boxClassName,
            "focus:caret-primary focus:outline-primary",
          )}
          value={text}
          onChange={(e) => onChange?.(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        ></input>
      )}
      {end !== undefined && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">{end}</div>
      )}
      {children}
    </div>
  );
}
