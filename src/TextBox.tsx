import classNames from "classnames";
import { ReactNode, useState } from "react";

export default function TextBox({
  caption,
  text,
  readOnly = false,
  strikeThrough,
  faded = false,
  emphasis = false,
  onChange,
  maxLength,
  captionAlwaysOnTop = false,
  captionNote,
  end,
  children,
}: {
  caption: string;
  text: string;
  // Only shows the text, wrapped instead of cut.
  readOnly?: boolean;
  strikeThrough: boolean;
  faded?: boolean;
  emphasis?: boolean;
  onChange?: (text: string) => void;
  maxLength?: number;
  captionAlwaysOnTop?: boolean;
  // Shown after the caption, when it is on top.
  captionNote?: ReactNode;
  // Shown at the end of the input.
  end?: ReactNode;
  children?: ReactNode;
}): ReactNode {
  const [focused, setFocused] = useState(false);

  const captionOnTop = focused || text || captionAlwaysOnTop;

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
      {captionOnTop && (
        <div
          className={classNames(
            "absolute -top-2 left-2 max-w-[calc(100%-1rem)] truncate bg-white text-xs px-0.5",
            focused ? "text-primary" : "text-neutral-700",
            emphasis && "font-medium",
          )}
        >
          {caption}
          {captionNote && (
            <span className="font-normal text-neutral-500">
              {" · "}
              {captionNote}
            </span>
          )}
        </div>
      )}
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
          type="text"
          placeholder={captionOnTop ? "" : caption}
          maxLength={maxLength}
          className={classNames(
            boxClassName,
            "placeholder:text-neutral-700 placeholder:font-light placeholder:text-base",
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
