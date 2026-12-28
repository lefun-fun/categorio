/// <reference types="vite/client" />

// Catalogs compiled on the fly by `@lingui/vite-plugin`.
// TODO This should be lingui's `Messages`, but `@lefun/dev-server` expects this.
declare module "*.po" {
  export const messages: Record<string, string>;
}
