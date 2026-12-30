import classNames from "classnames";
import { ReactNode } from "react";

const FADE_HEIGHT = "2.5rem";

// Scrolls, and fades at the bottom, as phones hide the scrollbars. The bottom padding
// is as high as the fade, so that at the end of the list only the padding fades.
export function ScrollList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div
      className={classNames("overflow-y-auto", className)}
      style={{
        paddingBottom: FADE_HEIGHT,
        maskImage: `linear-gradient(to bottom, black calc(100% - ${FADE_HEIGHT}), transparent)`,
        // So that a focused input doesn't stay in the fade.
        scrollPaddingBottom: FADE_HEIGHT,
      }}
    >
      {children}
    </div>
  );
}
