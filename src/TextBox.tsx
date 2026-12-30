import classNames from "classnames";
import { ReactNode, useState } from "react";

export default function TextBox({
  caption,
  text,
  readOnly,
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
  readOnly: boolean;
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
      <input
        type="text"
        placeholder={captionOnTop ? "" : caption}
        readOnly={readOnly}
        maxLength={maxLength}
        className={classNames(
          "px-3.5 w-full",
          end !== undefined && "pr-12",
          "pb-1.5 pt-2",
          "border border-neutral-400 rounded-xs",
          "text-neutral-800 placeholder:text-neutral-700",
          "font-medium placeholder:font-light",
          "text-lg placeholder:text-base",
          readOnly
            ? "focus:caret-transparent focus:outline-hidden"
            : "focus:caret-primary focus:outline-primary",
          strikeThrough ? "line-through" : "",
        )}
        value={text}
        onChange={(e) => {
          if (onChange) {
            const { value } = e.target;
            onChange(value);
          }
        }}
        onFocus={() => !readOnly && setFocused(true)}
        onBlur={() => !readOnly && setFocused(false)}
      ></input>
      {end !== undefined && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">{end}</div>
      )}
      {children}
    </div>
  );
}
